# Setup (about 10 minutes)

1. On GitHub, create a new **public** repo named exactly `AbdalrahmanAlzaro`.
2. Upload everything in this folder to it (drag the files into "Add file → Upload files", or use git):
   ```
   git clone https://github.com/AbdalrahmanAlzaro/AbdalrahmanAlzaro.git
   # copy these files in, then:
   git add . && git commit -m "New profile README" && git push
   ```
   Note: `.github` is a hidden folder — make sure it gets uploaded too.
3. Repo **Settings → Actions → General → Workflow permissions** → choose **Read and write permissions** → Save.
4. Open the **Actions** tab → **Profile cards** → **Run workflow**. When it turns green, open your profile.
   The "Sample data" labels disappear and your GitHub photo is redrawn in squares.

## Optional: count your private work
Most of your code is in private repos, so the languages card will only show public repos by default.
To include private ones: create a fine-grained token (GitHub → Settings → Developer settings →
Personal access tokens) with read-only access to "Contents" and "Metadata" on all your repos,
then add it in this repo under **Settings → Secrets and variables → Actions** as `PROFILE_TOKEN`.
Also turn on "Private contributions" in your profile's Contribution settings.

## Changing things
Edit only `profile/config.json` (about lines, stack, projects, links, accent colour: red / green / blue / purple),
then push. The cards redraw themselves. Run `git pull` before editing, since the daily update adds commits.

- Use your own photo instead of your GitHub avatar: add `profile/photo.jpg` (clear face, plain light background).
- Add a description to each project repo on GitHub (the "About" box) so the project cards show it.
- Local preview: `npm install && npm run build`, then open the SVGs in `assets/`.
