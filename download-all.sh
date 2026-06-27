#!/bin/bash
# Download ALL missing resources from opencpai.com
set -e
cd /Users/wangshijie/Downloads/hermes/opencpai-clone

echo "=== Phase 1: Download all JS files referenced in chat page ==="
# Extract all src="../js/..." from chat/index.html
grep -oE 'src="\.\./js/[^"]*"' chat/index.html | sed 's/src="\.\.\///' | sed 's/?.*//' | sed 's/"$//' | sort -u | while read f; do
  mkdir -p "$(dirname "$f")"
  if [ ! -f "$f" ] || [ "$(wc -c < "$f")" -lt 10 ]; then
    curl -s -L "https://www.opencpai.com/$f" -o "$f" 2>/dev/null
    echo "  + $f ($(wc -c < "$f") bytes)"
  fi
done

echo "=== Phase 2: Download CSS files from chat ==="
grep -oE 'href="\.\./css/[^"]*"' chat/index.html | sed 's/href="\.\.\///' | sed 's/?.*//' | sed 's/"$//' | sort -u | while read f; do
  mkdir -p "$(dirname "$f")"
  if [ ! -f "$f" ] || [ "$(wc -c < "$f")" -lt 10 ]; then
    curl -s -L "https://www.opencpai.com/$f" -o "$f" 2>/dev/null
    echo "  + $f ($(wc -c < "$f") bytes)"
  fi
done

echo "=== Phase 3: Download missing JS from other pages ==="
for page_html in channel/index.html custom/index.html download/index.html help/index.html knowledge/index.html auth/login.html; do
  if [ -f "$page_html" ]; then
    # Absolute path JS
    grep -oE 'src="/js/[^"]*"' "$page_html" 2>/dev/null | sed 's/src="//' | sed 's/?.*//' | sed 's/"$//' | sort -u | while read f; do
      if [ ! -f "$f" ] || [ "$(wc -c < "$f")" -lt 10 ]; then
        mkdir -p "$(dirname "$f")"
        curl -s -L "https://www.opencpai.com/$f" -o "$f" 2>/dev/null
        echo "  + $f"
      fi
    done
    # Absolute path CSS
    grep -oE 'href="/css/[^"]*"' "$page_html" 2>/dev/null | sed 's/href="//' | sed 's/?.*//' | sed 's/"$//' | sort -u | while read f; do
      if [ ! -f "$f" ] || [ "$(wc -c < "$f")" -lt 10 ]; then
        mkdir -p "$(dirname "$f")"
        curl -s -L "https://www.opencpai.com/$f" -o "$f" 2>/dev/null
        echo "  + $f"
      fi
    done
  fi
done

echo "=== Phase 4: Download all images from all pages ==="
for page_html in $(find . -name "*.html" -type f); do
  grep -oE 'src="[^"]*\.(png|jpg|jpeg|svg|gif|webp|ico)"' "$page_html" 2>/dev/null | sed 's/src="//' | sed 's/"$//' | sort -u | while read img; do
    # Handle relative paths
    if [[ "$img" == /* ]]; then
      url="https://www.opencpai.com$img"
      path=".$img"
    elif [[ "$img" == http* ]]; then
      url="$img"
      continue  # skip external URLs
    else
      # Relative to the page directory
      dir=$(dirname "$page_html")
      url="https://www.opencpai.com/$(cd "$dir" && realpath --relative-to=. "$img" 2>/dev/null || echo "$img")"
      path="$dir/$img"
    fi
    mkdir -p "$(dirname "$path")"
    if [ ! -f "$path" ] || [ "$(wc -c < "$path")" -lt 10 ]; then
      curl -s -L "$url" -o "$path" 2>/dev/null
      echo "  + $path"
    fi
  done
done

echo "=== Done ==="
echo "Total JS: $(find . -name '*.js' | wc -l)"
echo "Total CSS: $(find . -name '*.css' | wc -l)"
echo "Total HTML: $(find . -name '*.html' | wc -l)"
echo "Total images: $(find . \( -name '*.png' -o -name '*.svg' -o -name '*.ico' -o -name '*.jpg' -o -name '*.webp' \) | wc -l)"
