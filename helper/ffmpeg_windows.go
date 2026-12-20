//go:build windows

package main

import _ "embed"

// A minimal FFmpeg 7.1 (LGPL) built for LiveFlow: reads MPEG-TS from the helper and only converts
// the sound to AAC (MP2, MP3, AC-3, E-AC-3 and AAC in; AAC out). The picture is passed on unchanged.
//
//go:embed ffmpeg.exe
var ffmpegBin []byte

const ffmpegName = "ffmpeg-liveflow-7.1-1.exe"
