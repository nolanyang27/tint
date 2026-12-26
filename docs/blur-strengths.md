# How strongly screenshot tools blur and pixelate

Read from each tool's source code on December 26, 2026.

| | Median, normal screen (14 px text) | Median, 2x screen (28 px text) |
|---|---|---|
| **Blur**, sigma / font size | **0.54** (about 7.5 px) | 0.29 |
| **Pixelation**, block / font size | **0.57** (8 px) | 0.39 |

These are default settings. Nearly every tool has a slider, and none publishes what people pick. Each tool counts once, not weighted by its number of users.

## Blur (sigma in px)

| Tool, version read | Setting in the code | Is it a radius or a sigma? | True sigma, 1x / 2x | Ratio 1x / 2x | Source |
|---|---|---|---|---|---|
| Greenshot 1.3.328 | 3 | Box width, run twice | 1.15 / 1.15 | 0.08 / 0.04 | [code](https://github.com/greenshot/greenshot/blob/a771a8c7c19a6d13121ab22b94cd7bc192e59810/src/Greenshot.Editor/Drawing/Filters/BlurFilter.cs#L50) |
| GIMP (its GEGL engine) | 1.5 | Sigma | 1.5 / 1.5 | 0.11 / 0.05 | [code](https://github.com/GNOME/gegl/blob/5a03c4869ba0d494322100f9d779ee6852a4db19/operations/common/gaussian-blur.c#L36) |
| swappy | sigma 3.1, 2 passes (3 at 2x) | Labelled sigma, but the real kernel is wider | 6.2 / 7.6 | 0.44 / 0.27 | [code](https://github.com/jtheoof/swappy/blob/bfba999ecf413474dd142b136476dd73132d026f/src/render.c#L29) |
| KDE Spectacle | strength 0.25, so radius 17 (33 at 2x) | Stack-blur radius | 7.3 / 14.3 | 0.52 / 0.51 | [default](https://github.com/KDE/kquickimageeditor/blob/68f88b8fb276e44f056230987560c16172d6b904/src/annotationconfig.kcfg#L85), [formula](https://github.com/KDE/kquickimageeditor/blob/68f88b8fb276e44f056230987560c16172d6b904/src/annotations/traits.cpp#L144) |
| ksnip | factor 10 | Neither; a decay rate | 7.5 / 7.5 | 0.54 / 0.27 | [default](https://github.com/ksnip/kImageAnnotator/blob/d4c358b951e2181e009c8953b55a13f5d3cf0e0c/src/backend/Config.cpp#L669), [filter](https://github.com/ksnip/kImageAnnotator/blob/d4c358b951e2181e009c8953b55a13f5d3cf0e0c/src/annotations/misc/ImageBlurrer.cpp) |
| Satty | 8 (medium) | Sigma | 8 / 8 | 0.57 / 0.29 | [code](https://github.com/gabm/Satty/blob/cb05aea6eea22f1c630b4075b2de84e44978d78c/src/configuration.rs#L940) |
| ShareX 22 | 30 | Sigma | 30 / 30 | 2.14 / 1.07 | [default](https://github.com/ShareX/ShareX/blob/0fc922543f369d0cb36e2a609bccb1ad17faea0b/ShareX.ImageEditor/Integration/ImageEditorOptions.cs#L187) |
| Signal, Android | radius 25, on a copy shrunk to 300 px | Radius; sigma = 0.4r + 0.6 | about 85 on a 1080x2400 screenshot | 1.8 (48 px text) | [code](https://github.com/signalapp/Signal-Android/blob/c05596c69b6af86bd7383ff32c30090f6d80d0d2/lib/image-editor/src/main/java/org/signal/imageeditor/core/renderers/UriGlideRenderer.java#L55), [formula](https://android.googlesource.com/platform/frameworks/rs/+/refs/heads/main/toolkit/Blur.cpp) |
| Signal, iPhone | radius 25, on a copy shrunk to 300 px | Radius, treated here as sigma (inferred) | about 203 on a 2436 px tall screenshot | 4.0 (51 px text) | [code](https://github.com/signalapp/Signal-iOS/blob/8bbac7867195482f5f91d51aa5f2d93d323adeda/SignalUI/ImageEditor/ImageEditorCanvasView.swift#L1280) |

Without the two phone apps the medians are 0.52 and 0.27. The older ShareX 17 used [35](https://github.com/ShareX/ShareX/blob/5e11b70132f327290887c2aba1f043a1862bc169/ShareX.ScreenCaptureLib/Shapes/AnnotationOptions.cs#L102), a box width, for a sigma of 14.3 (ratio 1.0).

## Pixelation (block size in px)

| Tool | Block, 1x / 2x | Ratio 1x / 2x | Source |
|---|---|---|---|
| Greenshot 1.3.328 | 5 / 5 | 0.36 / 0.18 | [code](https://github.com/greenshot/greenshot/blob/a771a8c7c19a6d13121ab22b94cd7bc192e59810/src/Greenshot.Editor/Drawing/Filters/PixelizationFilter.cs#L41) |
| KDE Spectacle | 6 / 11 | 0.43 / 0.39 | [code](https://github.com/KDE/kquickimageeditor/blob/68f88b8fb276e44f056230987560c16172d6b904/src/annotations/traits.cpp#L187) |
| Satty | 8 / 8 | 0.57 / 0.29 | [code](https://github.com/gabm/Satty/blob/cb05aea6eea22f1c630b4075b2de84e44978d78c/src/configuration.rs#L939) |
| Gradia (at 100% zoom) | 8 / 8 | 0.57 / 0.29 | [code](https://github.com/AlexanderVanhee/Gradia/blob/3ac3d8170233c835ea6b69f608a3d773c90950bb/gradia/overlay/drawing_actions.py#L647) |
| GIMP (GEGL) | 16 / 16 | 1.14 / 0.57 | [code](https://github.com/GNOME/gegl/blob/5a03c4869ba0d494322100f9d779ee6852a4db19/operations/common/pixelize.c#L35) |
| ShareX 22 | 20 / 20 | 1.43 / 0.71 | [default](https://github.com/ShareX/ShareX/blob/0fc922543f369d0cb36e2a609bccb1ad17faea0b/ShareX.ImageEditor/Integration/ImageEditorOptions.cs#L188) |
| ksnip | 20 / 20 | 1.43 / 0.71 | [code](https://github.com/ksnip/kImageAnnotator/blob/d4c358b951e2181e009c8953b55a13f5d3cf0e0c/src/annotations/items/AnnotationPixelate.cpp) |

ShareX 22 shrinks with plain bilinear sampling, so each block looks at only a few pixels rather than a true average.

## Font sizes assumed

14 px: Windows 11 [body text](https://learn.microsoft.com/en-us/windows/apps/design/signature-experiences/typography). Double it for a 2x screen. iPhone body is [17 pt](https://learnui.design/blog/ios-font-size-guidelines.html), or 51 px at 3x. Android body is [16 sp](https://developer.android.com/develop/ui/compose/designsystems/material3), or 48 px at 3x. The 3x densities are our assumption.

## Tools already fixing this

- **Flameshot** now ignores the hidden pixels by default and paints from the border colours. The old way sits behind a setting called ["insecurePixelate"](https://github.com/flameshot-org/flameshot/blob/51c4157ea1adb33bd82bc65704fb2ffa63443980/src/utils/confighandler.cpp#L139). Left out of the medians.
- **Greenshot's current code** adds random noise and, where it has found text by OCR, sizes blur to [50% of text height and pixels to 75%](https://github.com/greenshot/greenshot/blob/c51715c05ec7c0496ef89347b86664a077272f25/src/Greenshot.Editor/Drawing/ObfuscationStrength.cs). Its comment says that below about 75% "the blocks of a known font can be told apart by trying candidate texts." We did not check whether this version has reached ordinary users.
- **CleanShot X** added [randomised pixelation](https://cleanshot.com/changelog) in 2021 and a black-out style in 2022.
- **Shottr** [scrambles pixels](https://shottr.cc/) on small areas.

## Not included

Google Photos, Samsung, WhatsApp, Snagit, CleanShot X and Shottr are closed source, and we found no published pixel values. Signal is the only phone app here, so the medians mostly describe desktop tools.
