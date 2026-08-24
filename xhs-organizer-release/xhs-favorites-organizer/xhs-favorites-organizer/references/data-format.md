# Data Format

Use this JSON shape for the classification plan consumed by `scripts/xhs_favorites_tool.mjs organize`.

```json
{
  "generated_at": "2026-06-29T00:00:00.000Z",
  "source_count": 1495,
  "expected_count": 2000,
  "album_order": [
    "旅行自驾与城市",
    "AI效率与编程"
  ],
  "album_descriptions": {
    "旅行自驾与城市": "旅行攻略、自驾路线、城市玩法与目的地灵感。",
    "AI效率与编程": "AI工具、自动化、编程与效率工作流。"
  },
  "assignments": [
    {
      "order": 1,
      "album": "AI效率与编程",
      "note_id": "6a2b76720000000035030ec9",
      "title": "也没人告诉我Obsidian这么方便啊",
      "author": "作者名",
      "type": "video",
      "liked_count": "5745",
      "url": "https://www.xiaohongshu.com/explore/...",
      "desc": "optional detail text",
      "date": "optional date"
    }
  ]
}
```

## Required Fields

- `assignments`: array of note assignments.
- `assignments[].note_id`: XHS note id.
- `assignments[].album`: target album name.
- `assignments[].order`: original favorites order, where smaller means earlier in the collected list.

## Recommended Fields

- `source_count`: readable favorites count from the collected list.
- `expected_count`: count shown by XHS on the profile page.
- `album_order`: exact target album order.
- `album_descriptions`: descriptions used when creating missing albums.
- `title`, `author`, `url`, `desc`, `date`: useful for reports and human review.

## Ordering

The organizer moves notes inside each album from largest `order` to smallest `order`. This makes XHS's newest-first album display usually match the original favorites order within each album.

## Outputs

The collection file produced by `collect` has this shape:

```json
{
  "collected_at": "2026-06-29T00:00:00.000Z",
  "expectedCount": 2000,
  "count": 1495,
  "notes": [
    {
      "order": 1,
      "note_id": "...",
      "xsec_token": "...",
      "title": "...",
      "type": "video",
      "author": "...",
      "liked_count": "...",
      "url": "..."
    }
  ]
}
```
