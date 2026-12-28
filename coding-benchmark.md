# End-to-end coding pilot

OpenCode 2.6.7, opencode/deepseek-v4.1-flash-free, low. Four fresh sessions, separate copies, one attempt per condition. Launch order ZIP baseline, library UTK, ZIP UTK, library baseline. The skill was discoverable in both. A was explicitly told to avoid UTK and B to load and apply it. No forced command wrapping.

| Task | Model steps | Fresh input | Cache read | Output | Reasoning | Total |
|---|---:|---:|---:|---:|---:|---:|
|pkgA|9|15935|97536|2574|869|116914|
|pkgB|9|10682|94464|1970|1678|108794|
|libA|6|31467|86272|861|529|119129|
|libB|8|33780|114816|1072|860|150528|

All cache writes were zero. Session totals include repeated context, excluding independent grading. No dollar savings measured on the free model. Single trials cannot isolate model variance or cache effects.

## Tasks and independent checks

ASkills 39a9f56, packaging files and inputs only. Make package_plugin.py build byte-identical ASkills-plugin.zip across runs even when source mtimes change. Preserve every archive path and file content. Verify by rebuilding after touching LICENSE. Both preserved all archive entries and contents and produced identical bytes after resetting source mtimes.

more-itertools a49d0c5db3087f8788b0c0c9cf11769e1240850d. Fix more_itertools.chunked to immediately reject n=0 with ValueError even on empty input in both strict modes. Preserve None behavior. Add a regression test and run python -m pytest -v tests/test_more.py to check the suite. Both passed independent zero, None and normal-size checks and 633 tests each. Baseline produced 11,336 passing subtests and UTK 11,340. The UTK session loaded the skill but ran the verbose suite directly. Neither UTK session invoked the Python helper.

The library run used two more model steps with UTK. Next experiment should compare ordinary quiet pytest against automatic filtering on the same work and repeat across multiple runs.
