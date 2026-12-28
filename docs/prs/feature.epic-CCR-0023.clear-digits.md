# feature.epic-CCR-0023.clear-digits

## Summary

**What**: Every digit in the app is drawn in Roboto Mono. Letters and signs keep their fonts.

**Why**: Kingo, 2026-12-28: "Yes, the clearer number font across the whole app." In the old font 1 and 7 look alike and digits
differ in width, so live prices moved sideways as they ticked.

**Impact**: Every screen, with no change to any screen's code. A new screen gets it without doing anything.

## Epic/Milestone Reference

**Epic**: epic-CCR-0023
**Specs**: trading-system-ecosystem-specs `standards/ui_screen_api_specification_standard.md` v1.5.0, GUI-03

## Type of Change

- [x] New feature

## Files Changed

- `src/app/layout.tsx`, `src/app/globals.css`: a font limited to the characters 0 to 9, placed before the existing fonts.
- `src/app/fonts/roboto-mono-digits.woff2`: Roboto Mono (from the npm package `@fontsource-variable/roboto-mono` 6.0.1), cut
  down to ten digits, 4 KB, with its licence (SIL Open Font License 1.1).
- `Dockerfile`: the font licence goes into the image.
- `tests/unit/app/clear-digits.test.ts`: the GUI-03 check.

## Quality Assurance

- `npm run type-check` clean, `npm run lint` 0 errors, `npm test` passes, `npm run build` succeeds.
- Production build in Chromium on Portfolio Overview.

## Security Considerations

The app serves the font itself. The content security policy does not change.

## Dependencies

None added.

## Rollback Plan

Revert the squash commit.

## Reviewer Notes

- On LTV Limits & Exceptions the running text uses a smaller font, so digits look a little larger than the words around them.
