# Redline

![License](https://img.shields.io/badge/license-MIT-blue.svg) [![Latest Stable Version](https://img.shields.io/packagist/v/ernestdefoe/redline.svg)](https://packagist.org/packages/ernestdefoe/redline)

A [Flarum 2](https://flarum.org) extension: edit a picture while writing a post (crop it, point at things, number the steps, cover or blur what shouldn't be seen) and put it back in the same spot.

![The editor: numbered steps, an arrow with a label, a blurred email address and a covered recovery code](screenshots/editor.png)

## What it does

- **Edit a picture in the draft.** Select a picture you uploaded and choose **Edit image**. When you're done, **Update image in post** puts the edited picture where the old one was. It works in all three editors:
  - **Markdown** (flarum/markdown): put the cursor inside the picture's code and the toolbar's Edit image button lights up.
  - **Rich Text** (fof/rich-text) and **Scribe**: click the picture and an Edit image button appears on it.
  - The swap is one step, so Undo brings the old picture back.

![The Edit image button on a selected picture in Rich Text](screenshots/edit-button.png)
- **Edit before inserting.** Members can turn on "Open pictures in the image editor before they are inserted" in their settings. Every picture they upload, drop or paste then opens in the editor first.
- **Tools.** Crop (free, square, 4:3, 16:9), turn and flip. Arrows with a color, thickness, solid, dashed or dotted line, and heads at the end, both ends or neither. Outlined or filled frames. Cover. Blur or pixelate with a strength. Pen and highlighter. Numbered steps (circle or square, three sizes). Labels with a filled, outlined or no background. A border, rounded corners, opacity and a background color for the whole picture.
- **Getting around.** Zoom, pan and fit; pinch and two-finger pan on phones; undo and redo. Every tool has a key: V select, C crop, A arrow, R frame, X cover, B blur, P draw, S steps, T label. Delete removes the selected mark and the arrow keys nudge it.

<img src="screenshots/phone.png" width="300" alt="The editor on a phone">

## Privacy

- The edited picture is drawn fresh into a single flat image. Nothing under a cover or a blur survives in the file, and it carries no EXIF, GPS or camera data.
- Blurred text can sometimes be read back, so the editor recommends Cover for passwords and codes.

![Blur warns that blurred text can be read back and offers Cover, in dark mode](screenshots/blur-dark.png)
- The picture you replaced is deleted, with its thumbnail, when the post is saved. Until then, Cancel or Undo leaves your post as it was. A picture that another post still shows is left alone. This happens whatever fof/upload's delete permissions say: you asked for it gone.
- **Keep originals** (off by default): replaced pictures move to private storage that only administrators can open, from Redline's page in the admin panel. Members never see them again, including the member who edited them. They are deleted with the member's account.

## Requirements

- [fof/upload](https://github.com/FriendsOfFlarum/upload) 2.1 or newer: Redline edits the pictures it stores. New pictures go through fof/upload's own upload, with its size, type and permission rules.
- If fof/upload stores files on S3 or another host, that bucket must send a CORS header allowing your forum's address. Otherwise browsers won't let the editor read the picture.
- PNG, JPEG and WebP pictures can be edited. Animated GIFs and SVGs can't.

## Install

```sh
composer require ernestdefoe/redline
php flarum extension:enable ernestdefoe-redline
php flarum cache:clear
```

Enabling it runs its migrations. It needs fof/upload.

## Update

```sh
composer update ernestdefoe/redline
php flarum migrate
php flarum cache:clear
```

## Settings

- **Keep originals**: keep replaced pictures in private storage for administrators instead of deleting them.
- Whoever may upload with fof/upload may use the editor.

## Links

- [Support](https://ernestdefoe.online)
- [Packagist](https://packagist.org/packages/ernestdefoe/redline)
- [Buy me a coffee](https://buymeacoffee.com/ernestdefoe)
