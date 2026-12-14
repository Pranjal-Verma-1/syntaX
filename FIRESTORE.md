# Enable private project saves

1. In Firebase Console, open project `syntax-3148c` and choose **Build → Firestore Database**. If the default database already exists, use it. Otherwise choose **Create database**, select **Standard edition**, use database ID `(default)`, choose the permanent location for your users, and start in **Production mode**.
2. From the syntaX repository root, authenticate the Firebase CLI as a project administrator and deploy the checked-in rules.

   ```sh
   npx firebase-tools login
   npx firebase-tools deploy --only firestore:rules --project syntax-3148c
   ```

   For a database shared with other apps, merge their existing rules into `firestore.rules` before deploying. Review overlapping matches: Firebase allows an operation if any matching rule grants access.
3. In **Firestore Database → Rules**, verify the published rules scope access to `/users/{uid}/projects/{projectId}` and require `request.auth.uid == uid`. Release the workspace build after those rules are active.

The workspace uses the signed-in user's Firebase ID token for a Firestore commit. Each explicit save creates a new project snapshot. Firestore assigns `createdAt` and `updatedAt` on the server. The first successful save creates the collection automatically.
