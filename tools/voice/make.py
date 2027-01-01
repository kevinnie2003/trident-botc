# 录播报的句子：python make.py <模型目录> <识别模型目录> <句子清单.json> <输出目录> [第几份 共几份]，用法见 README.md
# 每句录完用语音识别核对一遍，念错了换个语速重录，录过的跳过
import json, os, re, subprocess, sys
import numpy as np
import sherpa_onnx
from pypinyin import lazy_pinyin

VOICES = {'f': 15, 'm': 83}  # 女声、男声在 kokoro-multi-lang-v1_1 里的编号（用户 2027-01-01 挑的）
SPEEDS = [1.05, 1.0, 1.1, 0.95, 0.9]
DIGITS = '零一二三四五六七八九'


def number(n):
    return DIGITS[n] if n < 10 else ('' if n < 20 else DIGITS[n // 10]) + '十' + (DIGITS[n % 10] if n % 10 else '')


def spoken(line):
    """数字写成中文，两票不念二票"""
    line = re.sub(r'(?<!\d)2票', '两票', line)
    return re.sub(r'\d+', lambda m: number(int(m[0])), line) + ('？' if line.startswith('是否') else '。')


def sound(text):
    # 识别会把静音听成语气词，多出来的不算；平翘舌、前后鼻音分不清的也不算错
    text = re.sub(r'[^\u4e00-\u9fff]', '', text)
    return [re.sub('ng$', 'n', re.sub('^([zcs])h', r'\1', p)) for p in lazy_pinyin(text)]


def same(want, got):
    a, b = sound(want), sound(got)
    return b[:len(a)] == a and len(b) <= len(a) + 1


def head(x, sr, at):
    """“七票，票数够了”只留第一个“票”为止：两三个字单独念会含糊。at 是第二个“票”大概从哪一秒起，在它附近找最轻的地方截"""
    n = int(.01 * sr)
    r = np.array([np.sqrt((x[i:i + n] ** 2).mean()) for i in range(0, len(x) - n, n)])
    r = np.convolve(r, np.ones(3) / 3, 'same')
    a, b = max(0, int((at - .16) * 100)), int((at + .12) * 100)
    return x[:(a + int(r[a:b].argmin())) * n]


def trim(x, sr):
    k = np.where(np.abs(x) > .012)[0]
    y = x[max(0, k[0] - int(.02 * sr)):k[-1] + int(.06 * sr)].copy()
    n = int(.01 * sr)
    y[:n] *= np.linspace(0, 1, n)
    y[-n:] *= np.linspace(1, 0, n)
    return y


def level(x, sr):
    """每句一样响：按有声的部分算，不按整段"""
    n = int(.03 * sr)
    r = np.array([np.sqrt((x[i:i + n] ** 2).mean()) for i in range(0, max(1, len(x) - n), n)])
    y = x * (.13 / np.sqrt((r[r > r.max() * .25] ** 2).mean()))
    return np.tanh(y / .9) * .9


if __name__ == '__main__':
    model, asr, lines, out = [a.rstrip('/') + ('/' if i != 2 else '') for i, a in enumerate(sys.argv[1:5])]
    part, of = (int(a) for a in sys.argv[5:7]) if len(sys.argv) > 6 else (0, 1)
    tts = sherpa_onnx.OfflineTts(sherpa_onnx.OfflineTtsConfig(model=sherpa_onnx.OfflineTtsModelConfig(
        kokoro=sherpa_onnx.OfflineTtsKokoroModelConfig(model=model + 'model.onnx', voices=model + 'voices.bin', tokens=model + 'tokens.txt', lexicon=model + 'lexicon-us-en.txt,' + model + 'lexicon-zh.txt', data_dir=model + 'espeak-ng-data'),
        num_threads=1), max_num_sentences=1))
    ear = sherpa_onnx.OfflineRecognizer.from_sense_voice(model=asr + 'model.int8.onnx', tokens=asr + 'tokens.txt', num_threads=1, language='zh')

    def listen(x, sr):
        x = np.concatenate([np.zeros(sr // 3), x, np.zeros(sr // 3)])
        s = ear.create_stream()
        s.accept_waveform(16000, np.interp(np.arange(0, len(x), sr / 16000), np.arange(len(x)), x).astype(np.float32))
        ear.decode_stream(s)
        return s.result

    def heard(x, sr):
        return listen(x, sr).text

    todo = [(v, line, name) for line, name in json.load(open(lines)) for v in VOICES]
    for v, line, name in todo[part::of]:
        file = f'{out}{v}/{name}.mp3'
        if os.path.exists(file):
            continue
        first, got = None, ""
        for speed in SPEEDS:
            short = re.fullmatch(r'\d+票', line)
            a = tts.generate(spoken(line)[:-1] + '，票数够了。' if short else spoken(line), sid=VOICES[v], speed=speed)
            sr, x = a.sample_rate, np.array(a.samples, np.float32)
            if short:
                r = listen(x, sr)
                at = [t for w, t in zip(r.tokens, r.timestamps) if '票' in w]
                if len(at) < 2:
                    continue
                x = head(x, sr, at[1] - 1 / 3)
            x = trim(x, sr)
            first = first if first is not None else x
            got = heard(x, sr)
            if same(spoken(line), got):
                break
        else:
            x = first
            if first is None:
                print('没录成', v, line, flush=True)
                continue
            print('听不准', v, line, got, flush=True)
        os.makedirs(os.path.dirname(file), exist_ok=True)
        pcm = (level(x, sr) * 32767).clip(-32768, 32767).astype('<i2').tobytes()
        subprocess.run(['ffmpeg', '-y', '-v', 'error', '-f', 's16le', '-ar', str(sr), '-ac', '1', '-i', '-', '-map_metadata', '-1', '-write_xing', '0', '-id3v2_version', '0', '-b:a', '32k', file + '.part.mp3'], input=pcm, check=True)
        os.replace(file + '.part.mp3', file)
    print('完成', flush=True)
