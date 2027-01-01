# 播报的录音

AI 说书的播报、点票朗读放的是提前录好的音，在 `web/public/voice/`（`f` 女声、`m` 男声），句子清单在 `web/src/ui/voiceLines.ts`。中文才用，英文用浏览器自带的语音。

声音用开源模型 [Kokoro-82M-v1.1-zh](https://huggingface.co/hexgrad/Kokoro-82M-v1.1-zh)（Apache 2.0）在本机生成，不用 Key、不花钱。

加了、改了句子以后重录：

1. 从 [sherpa-onnx 的发布页](https://github.com/k2-fsa/sherpa-onnx/releases) 下载 `kokoro-multi-lang-v1_1`（tts-models）和 `sherpa-onnx-sense-voice-zh-en-ja-ko-yue-int8-2024-07-17`（asr-models，录完核对用），解压。
2. `pip install sherpa-onnx numpy pypinyin`，另外要有 `ffmpeg`。
3. 在仓库根目录跑：

```bash
node tools/voice/lines.mjs /tmp/lines.json     # 句子清单，顺便删掉不再用的录音
python tools/voice/make.py <kokoro 文件夹> <sense-voice 文件夹> /tmp/lines.json web/public/voice
```

录过的会跳过，只补缺的。句子多时在后面加“第几份 共几份”（`0 4`、`1 4`……）同时开几个。打印“听不准”的是识别没认对，自己听一下。

“7票”这种几个字的单独念会含糊，是从“7票，票数够了”里截出来的。
