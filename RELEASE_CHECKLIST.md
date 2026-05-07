# Release Checklist

Follow this before uploading a ZIP file to the Chrome Developer Dashboard.

## Before Upload

- Confirm `manifest.json` has the correct name, version, description, permissions, and icons.
- Confirm all icons in `icons/` are PNG files and load correctly.
- Load the extension unpacked from this folder.
- Test syncing on `https://www.youtube.com/feed/channels`.
- Test filtering on `https://www.youtube.com/`.
- Test the filter toggle.
- Test with a YouTube tab that was already open before loading the extension.
- Update the contact section in `PRIVACY.md`.
- Publish the repository and use the public `PRIVACY.md` URL in the Chrome Web Store dashboard.

## Build Upload ZIP

Run this from PowerShell in the project root:

```powershell
.\tools\package.ps1
```

The ZIP will be created in `releases/`.

## Chrome Developer Dashboard

1. Go to the Chrome Developer Dashboard.
2. Click Add new item.
3. Upload the ZIP from `releases/`.
4. Fill in the store listing using `STORE_LISTING.md`.
5. Complete the Privacy tab using the permission justifications.
6. Add screenshots.
7. Submit for review.

## After Upload

- Do not change `manifest.json` metadata in-place after uploading.
- For any fix, increment the manifest version and upload a new ZIP.
- Tag matching source releases in Git, for example `v1.0.0`.
