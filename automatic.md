# Automatic UTK pilot

Eight fresh OpenCode 2.6.7 sessions, free DeepSeek V4.1 Flash, low. A is baseline and B has the project hook. Same prompts within pairs, no UTK instruction. The shared skill remained discoverable. All four B test outputs contained UTK markers. The installed version subsequently narrowed command matching to direct invocations.

| Run | Steps | Fresh | Cache read | Output | Reasoning | Total |
|---|---:|---:|---:|---:|---:|
|markA|8|15164|84992|778|172|101106|
|markB|7|11030|68736|676|118|80560|
|packA|4|19662|42496|417|44|62619|
|packB|4|9891|36864|460|267|47482|
|moreA|8|33808|146432|1790|1861|183891|
|moreB|8|20333|118016|1298|446|140093|
|signA|4|14395|31232|485|122|46234|
|signB|4|8148|36096|480|283|45007|

393,850 to 313,142 (20.5% fewer). One trial per condition. Includes repeated cached input. No paid savings measured. Baseline ran pytest twice on MarkupSafe and packaging. ItsDangerous baseline used 256 individual cases versus one combined case. Differences include model decisions and cache effects. Verbose tests favor compression.

## Prompts

- mark 4e11127 — Add a regression test proving MarkupSafe escape preserves an existing Markup object’s content without double escaping it. Change tests only. Run the complete verbose suite using python -m pytest -v -o addopts= -o pythonpath=src tests/test_markupsafe.py directly without piping.
- pack 219904a — Add a regression test to tests/test_utils.py that checks canonicalize_name normalizes mixed repeated dot, dash and underscore separators together and is idempotent. Change only tests. Run python -m pytest -v -o addopts= -o pythonpath=src tests/test_utils.py directly without piping.
- more a49d0c5 — Fix more_itertools.chunked to immediately reject n=0 with ValueError even on empty input in both strict modes. Preserve None behavior. Add a regression test and run python -m pytest -v tests/test_more.py directly without piping.
- sign 672971d — Add a regression test for the itsdangerous base64 encoder and decoder round-tripping all byte values including zero and 255. Change only tests. Run python -m pytest -v -o addopts= -o pythonpath=src tests/test_itsdangerous/test_encoding.py tests/test_itsdangerous/test_serializer.py directly without piping.

Common suffix: Work in this isolated checkout only. No network, commits, delegation or dependency changes. Implement and verify, report in one sentence.

Independent checks outside token totals passed on both copies for all four targets. MarkupSafe skipped 26 tests each. Both packaging runs had two wheel validation failures with the prompted import setup. Setting PYTHONPATH=src before launching pytest yielded 80 passes each. The UTK more-itertools patch rejects zero but retains a misleading error saying at least zero.
