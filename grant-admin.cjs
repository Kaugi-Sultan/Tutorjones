
const admin = require("firebase-admin");

const identifier = process.argv[2]?.trim();
if (!identifier) {
  console.error("Usage: node grant-admin.cjs <firebase-admin-email-or-uid>");
  process.exitCode = 1;
} else if (!process.env.GOOGLE_APPLICATION_CREDENTIALS) {
  console.error("Set GOOGLE_APPLICATION_CREDENTIALS to a Firebase service-account JSON file.");
  process.exitCode = 1;
} else {
  admin.initializeApp({
    credential: admin.credential.applicationDefault(),
    projectId: "tutorjones",
  });

  async function grantAdmin() {
    const user = identifier.includes("@")
      ? await admin.auth().getUserByEmail(identifier)
      : await admin.auth().getUser(identifier);
    await admin.auth().setCustomUserClaims(user.uid, {
      ...user.customClaims,
      admin: true,
    });

    console.log("Administrator permission granted!");
    console.log("Email:", user.email);
    console.log("UID:", user.uid);
  }

  grantAdmin().catch((error) => {
    console.error("Could not grant Firebase admin access:", error.message);
    process.exitCode = 1;
  });
}
