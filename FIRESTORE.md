# Publish project-management rules

In [Firebase Console](https://console.firebase.google.com/project/syntax-3148c/firestore/databases/-default-/security/rules), select project `syntax-3148c`, database `(default)`, and the **Rules** tab. Replace the editor contents with the complete checked-in `firestore.rules`, click **Publish**, and confirm the active revision.

Version 72 creates documents with six fields. Its saves still pass these rules. The first update to one of those documents advances its revision from an implicit zero to one. Each subsequent update advances it once. The workspace and dashboard submit the exact Firestore document update time as a precondition on updates and deletes. Firestore rules validate project fields, ownership, immutable creation time, the next revision and the server update timestamp. A delete has no post-write document to validate, so the client supplies the concurrency precondition on its delete commit.

Before releasing the candidate, verify the active rules and exercise create, open, edit/save, rename, duplicate and delete using a disposable signed-in project. Check a stale second-tab write and verify that a guest cannot read or mutate the project.
