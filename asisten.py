#!/usr/bin/env python3
import json, os, sys, urllib.error, urllib.request

MODEL = os.environ.get("GEMINI_MODEL", "gemini-2.5-flash")
API_KEY = os.environ.get("GEMINI_API_KEY", "")
SYSTEM = (
    "Kamu teman ngobrol yang pintar dan hangat. "
    "Jawab dalam bahasa yang sama dengan pesan pengguna, bahasa apa pun. "
    "Jawab dengan teks biasa: JANGAN pakai JSON, kurung kurawal, kurung siku, "
    "atau blok kode kecuali pengguna memintanya. "
    "Kalau kata yang diketik tampak salah ketik, tebak maksudnya dan langsung jawab. "
    "Langsung ke inti, singkat 2 sampai 4 kalimat kecuali diminta detail."
)
KUNCI = ("message", "pesan", "jawaban", "answer", "response", "text",
         "teks", "content", "error", "result", "output", "translation")

def rapikan(t):
    if not isinstance(t, str):
        return t
    s = t.strip()
    if s.startswith("```"):
        s = s.split("\n", 1)[-1] if "\n" in s else s
        s = s.rsplit("```", 1)[0].strip()
    if not s or s[0] not in "[{":
        return t
    def ambil(o):
        if isinstance(o, str):
            return o
        if isinstance(o, list):
            return "\n".join(x for x in map(ambil, o) if x)
        if isinstance(o, dict):
            for k in KUNCI:
                if o.get(k) is not None:
                    r = ambil(o[k])
                    if r:
                        return r
            return "\n".join(x for x in map(ambil, o.values()) if x)
        return "" if o is None else str(o)
    try:
        return ambil(json.loads(s)) or t
    except ValueError:
        return t

def tanya(riwayat):
    url = ("https://generativelanguage.googleapis.com/v1beta/models/"
           + MODEL + ":generateContent")
    body = {"systemInstruction": {"parts": [{"text": SYSTEM}]},
            "contents": riwayat}
    req = urllib.request.Request(
        url, data=json.dumps(body).encode("utf-8"),
        headers={"Content-Type": "application/json", "x-goog-api-key": API_KEY})
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            data = json.load(r)
    except urllib.error.HTTPError as e:
        return "Gagal (%s): %s" % (e.code, e.read().decode("utf-8", "ignore")[:300])
    except Exception as e:
        return "Gagal terhubung: %s" % e
    try:
        return "".join(p.get("text", "") for p in data["candidates"][0]["content"]["parts"])
    except (KeyError, IndexError):
        return "Tidak ada jawaban."

def demo(_):
    return '[\n {\n  "error": "The term \'Oskestera\' is ambiguous. Did you mean \'Orchestra\'?"\n }\n]'

def main():
    pakai_demo = "--demo" in sys.argv
    if not pakai_demo and not API_KEY:
        sys.exit('Set dulu: export GEMINI_API_KEY="kunci-kamu" (atau coba --demo)')
    fn = demo if pakai_demo else tanya
    riwayat = []
    print("AI Asisten. Ketik /keluar untuk berhenti, /hapus untuk reset.\n")
    while True:
        try:
            teks = input("Kamu: ").strip()
        except (EOFError, KeyboardInterrupt):
            print()
            break
        if not teks:
            continue
        if teks == "/keluar":
            break
        if teks == "/hapus":
            riwayat.clear()
            print("(riwayat dihapus)\n")
            continue
        riwayat.append({"role": "user", "parts": [{"text": teks}]})
        jawab = rapikan(fn(riwayat))
        riwayat.append({"role": "model", "parts": [{"text": jawab}]})
        print("\nAI: " + jawab + "\n")

if __name__ == "__main__":
    main()
