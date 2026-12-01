# Firestore Security Specification — مَقْرَأَةُ ارْتَقِ

## 1. Data Invariants
1. Every document under `/users/{userId}` belongs strictly to the authenticated Firebase user whose `request.auth.uid == userId`.
2. Every subcollection document (`faces`, `adhkar`, `favorites`, `bookmarks`, `notes`, `routine`) must carry `userId == request.auth.uid`, validated on create and immutable on update.
3. No unauthenticated or unverified-email writes are allowed (`request.auth.token.email_verified == true`).
4. `list` queries are forbidden on `/users` (preventing user enumeration/PII scraping) and on subcollections must satisfy `resource.data.userId == request.auth.uid`.
5. Every string has explicit `.size()` bounds, every array has a `.size()` ceiling (`history.size() <= 500`, `logs.size() <= 200`), and `updatedAt` must equal `request.time`.

## 2. Adversarial Payloads ("Dirty Dozen")
1. **Unauthenticated read on `/users/u1`**: Missing `request.auth` -> `PERMISSION_DENIED`.
2. **Cross-user read on `/users/u2/notes/n1` as `u1`**: `request.auth.uid != userId` -> `PERMISSION_DENIED`.
3. **Unverified email write on `/users/u1/faces/face-1`**: `email_verified: false` -> `PERMISSION_DENIED`.
4. **Shadow field injection on `UserProfile` (`{ uid: "u1", isAdmin: true }`)**: Rejected by `hasOnly(...)` -> `PERMISSION_DENIED`.
5. **Identity spoofing on `UserNote` (`userId: "other-uid"`)**: `incoming().userId != request.auth.uid` -> `PERMISSION_DENIED`.
6. **Immutable field mutation on `UserProfile` (`createdAt` altered)**: Rejected by `incoming().createdAt == existing().createdAt` -> `PERMISSION_DENIED`.
7. **ID poisoning (`faceId` length > 128 or invalid chars `$bad!`)**: Rejected by `isValidId(faceId)` -> `PERMISSION_DENIED`.
8. **Content exhaustion (`UserNote.content` > 4000 chars)**: Rejected by `data.content.size() <= 4000` -> `PERMISSION_DENIED`.
9. **Array overflow (`FaceProgress.logs` > 200 items)**: Rejected by `data.logs.size() <= 200` -> `PERMISSION_DENIED`.
10. **Client-forged timestamp (`updatedAt` != `request.time`)**: Rejected by `incoming().updatedAt == request.time` -> `PERMISSION_DENIED`.
11. **Collection enumeration (`list /users`)**: No `list` rule on `/users` -> `PERMISSION_DENIED`.
12. **Unscoped `list` query on `/users/u1/notes` missing `where('userId', '==', uid)`**: Rejected when rule requires `existing().userId == request.auth.uid` -> `PERMISSION_DENIED`.
