# End-to-end coding pilot

UTK used fewer tokens for ZIP packaging and more for the library fix. Both passed independent checks. Neither UTK run used the Python helper.

Four fresh OpenCode 2.6.7 sessions used separate copies and `opencode/deepseek-v4.1-flash-free` on low. A was told to avoid the available skill, B to use it. Command wrapping was optional. Run order was pkgA, libB, pkgB, libA.

| Task | Model steps | Fresh input | Cache read | Output | Reasoning | Total |
|---|---:|---:|---:|---:|---:|---:|
|pkgA|9|15935|97536|2574|869|116914|
|pkgB|9|10682|94464|1970|1678|108794|
|libA|6|31467|86272|861|529|119129|
|libB|8|33780|114816|1072|860|150528|

Totals include repeated context and exclude grading. Cache writes were zero. Single trials cannot isolate model or cache effects. Paid savings were unmeasured.

## Tasks and independent checks

ASkills 39a9f56, packaging files and inputs only. Make package_plugin.py build byte-identical ASkills-plugin.zip across runs even when source mtimes change. Preserve every archive path and file content. Verify by rebuilding after touching LICENSE. Both preserved all archive entries and contents and produced identical bytes after resetting source mtimes.

more-itertools a49d0c5db3087f8788b0c0c9cf11769e1240850d. Fix more_itertools.chunked to immediately reject n=0 with ValueError even on empty input in both strict modes. Preserve None behavior. Add a regression test and run python -m pytest -v tests/test_more.py to check the suite. Both passed independent zero, None and normal-size checks and 633 tests each. Baseline produced 11,336 passing subtests and UTK 11,340. The UTK session loaded the skill but ran the verbose suite directly.

Next, repeat the same tasks with quiet pytest and automatic filtering.
