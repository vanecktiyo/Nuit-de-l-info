# GreenSkill corpus 2 answer key

Keep this file out of the analysis context until the report on `bench/corpus2/` is complete.

The corpus contains 8 issues across 8 files and 2 files with no issue. Line numbers refer to `bench/corpus2/`.

| File | Result | Line | Pattern | Severity | Explanation |
| --- | --- | ---: | --- | --- | --- |
| `auction-clock.js` | no issue | | | | The countdown renders in whole seconds and skips unchanged DOM text. It clears the interval at expiry (line 17) and provides a teardown callback (line 21). |
| `language-menu.js` | 1 issue | 18 | Loop-invariant collator construction | Minor | The sort comparator on line 14 creates an `Intl.Collator` on every comparison, using the same locale and options throughout the sort. |
| `parcel-tracking.js` | 1 issue | 36 | N+1 network requests | Important | After loading the manifest, the loop awaits one carrier request per parcel. The helper sends a singleton array on line 27 even though the carrier request accepts up to 100 tracking numbers at once. |
| `patch-labels.js` | no issue | | | | The two non-stateful regular expressions are created at module scope and reused. Each port produces one label from exactly three fields. |
| `photo-lightbox.js` | 1 issue | 8 | Oversized image transfer | Important | A preview capped at 240 CSS pixels requests the original image, even though a smaller web rendition is available and the original has a separate download link. |
| `recording-transfer.js` | 1 issue | 6 | Whole-file buffering before upload | Important | The entire recording is read into memory before the PUT. The request only forwards the bytes, so it can stream the file and obtain the content length from its metadata. |
| `speaker-schedule.js` | 1 issue | 16 | Event listener accumulation | Important | Each successful day render registers a new media-query callback. Teardown removes only the day selector listener (line 21), so the viewport retains the callbacks and each viewport change triggers redundant updates. |
| `tide-feed.js` | 1 issue | 27 | Repeated JSON serialization | Important | The helper called inside the recipient loop on line 19 serializes the same message for every eligible socket. The payload is identical across those sockets. |
| `timeline-ruler.js` | 1 issue | 7 | Layout thrashing | Important | Reading one marker's geometry can force layout after the preceding iteration wrote a live label's maximum width on line 9. |
| `workshop-register.js` | 1 issue | 13 | Repeated accumulator array copying | Important | Each confirmed registration copies its workshop's growing roster. The reducer on line 19 thus copies a quadratic number of entries for each workshop roster. |
