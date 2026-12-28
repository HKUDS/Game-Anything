#!/bin/sh
set -eu
src=$(cd "$(dirname "$0")" && pwd)
cd "$1"
: "${NDK_BIN:?Set NDK_BIN to the installed LLVM toolchain bin directory}"
clang -I. -Wall -Werror "$src/mobile.c" -o policy
./policy
"$NDK_BIN/aarch64-linux-android30-clang" -shared -Werror -fPIC touch.c -landroid -o libtouch.so
for sdk in iphoneos iphonesimulator; do
  xcrun --sdk "$sdk" clang -arch arm64 -Werror -fmodules -c touch.m -o "$sdk.o"
  xcrun vtool -show-build "$sdk.o"
done
file libtouch.so
