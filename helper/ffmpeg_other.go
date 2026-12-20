//go:build !windows

package main

// Outside Windows (tests) the helper uses the FFmpeg named in LIVEFLOW_FFMPEG.
var ffmpegBin []byte

const ffmpegName = ""
