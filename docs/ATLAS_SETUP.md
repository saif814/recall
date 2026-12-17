# MongoDB Atlas setup

1. Create a free account at https://www.mongodb.com/cloud/atlas and create a project.
2. **Create a cluster**: choose the free **M0** tier and the region closest to where your API will run (for Render, pick the same continent).
3. **Database Access** → Add New Database User → authentication "Password". Use a strong generated password and the built-in role **Read and write to any database** (or restrict to the `recall` database). If the password has special characters, URL-encode them in the connection string (`@` → `%40`, `:` → `%3A`, `/` → `%2F`).
4. **Network Access** → Add IP Address.
   - Local development: "Add Current IP Address".
   - Render free tier has no fixed outbound IP, so for deployment you need `0.0.0.0/0` (allow from anywhere). The database user password is then your protection, so keep it strong and never commit it.
5. **Connect** → Drivers → copy the connection string and put the database name before the `?`:

   ```
   mongodb+srv://USER:PASSWORD@cluster0.xxxxx.mongodb.net/recall?retryWrites=true&w=majority
   ```

6. Put it in `apps/api/.env` as `MONGODB_URI=...` (locally) or in the Render dashboard (production).
7. Start the API. On startup it builds the indexes (unique email, partial unique URL key, text index). Check Atlas → Browse Collections → `recall.resources` → Indexes.

M0 limits: 512 MB storage, shared CPU, no Atlas Vector Search guarantees on all tiers. Storing 768-float embeddings costs about 6 KB per memory.

## Optional: Atlas Vector Search

Only needed if you want approximate nearest-neighbour search instead of the built-in cursor scan. See [SEMANTIC_SEARCH.md](SEMANTIC_SEARCH.md).
