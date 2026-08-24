# XHS Flow Notes

These notes capture the browser behavior validated on XHS web.

## Internal API Access

After loading an XHS web page, expose the webpack require function:

```js
window.webpackChunkxhs_pc_web.push([[Math.floor(Math.random() * 1e9)], {}, (req) => {
  window.__codexWebpackRequire = req;
}]);
const api = window.__codexWebpackRequire(25717);
```

Useful exports observed:

- `api.yC`: list user boards/albums.
- `api.Ks`: list board notes.
- `api.xh`: create board.
- `api.d0`: move note to board.

If module `25717` or these export names stop working, inspect current webpack chunks from the page or rediscover the request by using the UI fallback below.

## Board Operations

List boards:

```js
await api.yC({
  params: {
    userId,
    page: 1,
    num: 30,
    imageFormats: "jpg,webp,avif",
    xsecToken: "",
    xsecSource: ""
  }
});
```

Create board:

```js
await api.xh({ name, desc, privacy: 1 });
```

Move a normal collected note into a target board:

```js
await api.d0({
  target_board_id: targetBoardId,
  notes_id: noteId
});
```

Move a note already inside another board:

```js
await api.d0({
  source_board_id: sourceBoardId,
  target_board_id: targetBoardId,
  notes_id: noteId
});
```

The `notes_id` field name is important. Attempts with only `note_id`, `noteId`, `board_id`, or array-style names can return success-like responses without actually moving the note.

## Verification

For large boards, first-page or cursor reads can undercount even after successful moves. Use board-list `total` values for final verification, and compare them with planned counts.

## UI Fallback

If direct `note/move` fails after an XHS change:

1. Open a note detail page from the favorites list.
2. Click the collect button to cancel collection.
3. Click the collect button again.
4. In the success toast, click `加入专辑`.
5. Select the target album.
6. Watch network requests for `/api/sns/web/v1/note/move`.
7. Capture the exact request body and update the script.
8. If anything fails after uncollecting, immediately recollect the note to restore it.

This fallback revealed the working payload:

```json
{
  "target_board_id": "<board id>",
  "notes_id": "<note id>"
}
```

## Operational Caveats

- Use a persistent browser profile so the user does not need to log in repeatedly.
- XHS may close connections when a system proxy interferes; launch with `--no-proxy-server`.
- Keep operations rate-limited with a delay around 300-500 ms.
- Do a test batch with `--limit=20` before moving a large collection.
- Preserve existing albums unless the user explicitly asks to rename, delete, or change privacy.
