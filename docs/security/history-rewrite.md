# Git history cleanup (gated, destructive)

The working tree no longer contains plaintext project names, old `thumb.jpg` files or old asset directories. They still exist in earlier git history and remain downloadable from a public repository.

Removing them requires rewriting history and force-pushing. This is destructive and must be done by the owner with a backup.

## 1. Backup

```bash
git bundle create ../holzviewer-backup-$(date +%Y%m%d).bundle --all
git tag backup-before-history-rewrite
git push origin backup-before-history-rewrite
```

Keep the bundle offline until the rewrite is verified.

## 2. Rewrite

Install `git-filter-repo`, then remove old paths:

```bash
git filter-repo \
  --path library/<old-project-dir-a> --invert-paths \
  --path library/<old-project-dir-b> --invert-paths
```

Also remove old `library/projects.json` revisions if required. Inspect `git log --all -- library/` before and after.

## 3. Force-push

```bash
git push --force-with-lease origin main
```

Every collaborator and fork must re-clone. Force-push invalidates open PRs and cached clones.

## 4. Rotate the password

A history rewrite does not make the old password safe. Rotate it with `scripts/rekey-library.mjs` (when added) or by re-running the migration with a new password.

Do not run this document's commands automatically from an agent session.
