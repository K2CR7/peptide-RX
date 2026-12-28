/*
  Resets one user's password in the LOCAL dev database.

  Usage, from the server directory:

      node scripts/set-password.js [email]

  Defaults to the dev account if no email is given. The password is typed at
  a hidden prompt and read straight into bcrypt -- it is never taken from a
  command-line argument (argv is visible in the process list and in shell
  history), never echoed, and never printed back. Only the hash is written.

  The account itself is untouched: this is an UPDATE of one column. No row is
  created and nothing is deleted, so the stack, logs and check-ins behind the
  account all survive.
*/
import bcrypt from "bcryptjs";
import dotenv from "dotenv";
import readline from "node:readline";
import { PrismaClient } from "@prisma/client";

dotenv.config();

/*
  The guard that makes this safe to keep in the repo. The script hashes
  whatever DATABASE_URL points at, and a .env swapped to a hosted database
  would make a local-looking command rewrite a real user's credentials. Local
  hosts only, and it refuses rather than asks.
*/
const url = process.env.DATABASE_URL ?? "";
const host = (() => {
  try { return new URL(url).hostname; } catch { return ""; }
})();
if (!["localhost", "127.0.0.1", "::1"].includes(host)) {
  console.error(
    `Refusing to run: DATABASE_URL points at "${host || "an unreadable URL"}", not a local host.\n` +
    "This script only resets passwords in a local dev database.",
  );
  process.exit(1);
}

const email = process.argv[2] ?? "kaydenrick2018@gmail.com";

/** Reads a line with echo suppressed, so the password never reaches the screen. */
function askHidden(prompt) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    const onData = (char) => {
      // Re-print the prompt with nothing after it, swallowing the keystroke.
      if (![ "\n", "\r", "\u0004" ].includes(char.toString())) {
        readline.clearLine(process.stdout, 0);
        readline.cursorTo(process.stdout, 0);
        process.stdout.write(prompt);
      }
    };
    process.stdin.on("data", onData);
    rl.question(prompt, (value) => {
      process.stdin.removeListener("data", onData);
      rl.close();
      process.stdout.write("\n");
      resolve(value);
    });
  });
}

const prisma = new PrismaClient();

try {
  const user = await prisma.user.findUnique({ where: { email }, select: { id: true, email: true } });
  if (!user) {
    console.error(`No account found for ${email}.`);
    process.exit(1);
  }

  console.log(`Setting a new password for ${user.email} on ${host}.`);

  const first = await askHidden("New password: ");
  if (first.length < 8) {
    console.error("Too short -- the app requires at least 8 characters. Nothing was changed.");
    process.exit(1);
  }
  const second = await askHidden("Confirm:      ");
  if (first !== second) {
    console.error("The two entries did not match. Nothing was changed.");
    process.exit(1);
  }

  // Cost 12, the same factor routes/auth.ts uses, so sign-in behaves identically.
  const passwordHash = await bcrypt.hash(first, 12);
  await prisma.user.update({ where: { email }, data: { passwordHash } });

  console.log(`Done. ${user.email} can sign in with the new password.`);
} finally {
  await prisma.$disconnect();
}
