# Design: Lokale KI, Akten-Chat (REQ-126 bis REQ-128)

Stand 15.12.2026. Nur der Akten-Chat ist hier entworfen; Modellwahl der übrigen KI-Funktionen ist offen.

## Modellempfehlung Akten-Chat
**Qwen3-4B-Instruct-2507** (Qwen/Hugging Face) als Startkandidat.
- Lizenz Apache-2.0, 4,0 Mrd. Parameter, 262.144 Token Kontext nativ, nur Nicht-Denkmodus ("does not generate `<think></think>` blocks"). Das passt zu "großer Kontext, wenig Reasoning". Quelle: [Modellkarte](https://huggingface.co/Qwen/Qwen3-4B-Instruct-2507), [config.json](https://huggingface.co/Qwen/Qwen3-4B-Instruct-2507/blob/main/config.json).
- Die Modellkarte rät bei Speichermangel, den Kontext zu verkleinern (Beispiel 32.768).

Alternative **Gemma 3 4B** (Vorgänger, siehe auch Gemma 4 unten): 128K Kontext, 5:1 lokale/globale Schichten mit 1024er-Fenster, dadurch kleinerer KV-Cache; Tabelle 3 nennt für 4B bei 32.768 Token und 8-Bit-KV 12,7 GB (bf16) bzw. 7,3 GB (int4) insgesamt. Quelle: [Gemma 3 Technical Report](https://arxiv.org/abs/2503.19786). Die Lizenz der Modellgewichte ist dort nicht genannt; vor einer Wahl die Gemma-Nutzungsbedingungen prüfen.

## KV-Cache bei langem Kontext (eigene Rechnung)
Aus config.json: 36 Schichten, 8 KV-Köpfe, head_dim 128. Je Token 2 × 36 × 8 × 128 × 2 Byte = 147.456 Byte (144 KiB) bei f16.

| Kontext | KV-Cache f16 |
|---|---|
| 32.768 | 4,5 GiB |
| 65.536 | 9 GiB |
| 131.072 | 18 GiB |
| 262.144 | 36 GiB (passt nicht in 32 GB) |

Folge: Die native Länge ist auf dem Zielprofil nicht nutzbar; der Kontext muss per Konfiguration begrenzt werden (REQ-118 Kriterium 3, REQ-128 Kriterium 3). llama.cpp bietet quantisierten KV-Cache (`--cache-type-k/-v`, erlaubt u. a. q8_0, q4_0; Standard f16) und `--ctx-size`. Quelle: [llama.cpp Server-Doku](https://github.com/ggml-org/llama.cpp/blob/master/tools/server/README.md). Mit q8_0 ist grob die Hälfte zu erwarten (Rechnung, nicht belegt).

## Ein Modell oder zwei?
Nicht belegt, daher offen. Abwägung: Ein gemeinsames Modell spart Arbeitsspeicher (nur ein Satz Gewichte, ein Cache). Die formale Prüfung (REQ-113) braucht aber mehr Reasoning, der Chat mehr Kontext; ein stärkeres Modell für die Prüfung würde neben dem Chat-Modell geladen und zählt gegen das Speicherziel (REQ-128 Kriterium 2). Empfehlung: Chat zuerst mit dem kleinen Modell bauen, Prüf-KI getrennt entscheiden und erst nach Messung auf der Referenzhardware zusammenlegen oder trennen.

## Gemma 4 E4B (Stand 15.12.2026)
Quelle: [Modellkarte](https://huggingface.co/google/gemma-4-E4B) und [config.json](https://huggingface.co/google/gemma-4-E4B/blob/main/config.json).
- Lizenz laut Karte Apache-2.0 (verlinkte Gemma-4-Lizenzseite nicht gelesen). 4,5 Mrd. "effektive" Parameter, 8 Mrd. mit Per-Layer-Embeddings. 128K Kontext. Text und Bild, Audio bis 30 s, native Funktionsaufrufe. Denkmodus per `<|think|>` im Systemprompt schaltbar.
- Aufbau: 42 Schichten, 35 mit Gleitfenster (512 Token, 2 KV-Köpfe, head_dim 256) und 7 globale (head_dim 512); `num_kv_shared_layers: 18`.
- KV-Cache (eigene Rechnung, f16, nur globale Schichten wachsen mit dem Kontext, 2 KV-Köpfe auch für globale angenommen): 28 KiB je Token, also ca. 0,9 GiB bei 32K und ca. 3,5 GiB bei 128K, plus rund 35 MiB für die Fensterschichten. Zum Vergleich Qwen3-4B: 18 GiB bei 128K. Die Rechnung nimmt an, dass die Laufzeit (llama.cpp) das Gleitfenster im Cache auch nutzt; das ist nicht geprüft. Die geteilten Schichten (`num_kv_shared_layers`) könnten ihn weiter senken, die Karte erklärt das Feld nicht.
- Gewichte: 8 Mrd. Parameter in bf16 wären ca. 16 GB; ob die Per-Layer-Embedding-Tabellen ausgelagert werden können, steht nicht auf der Karte. Quantisierte Größen nicht geprüft.
- Schwäche: Die Karte nennt für E4B bei MRCR v2 (8 Nadeln, 128K) nur 25,4 %. Wie zuverlässig der Chat bei vollem Kontext ist, ist offen.
- Fazit: Für den Akten-Chat vom Speicher her besser als Qwen3-4B bei langem Kontext und mit freier Lizenz. Ob Qualität und Geschwindigkeit auf 8 Kernen reichen, zeigt nur eine Messung mit echten Akten. Empfehlung: beide Kandidaten in dieselbe Messung nehmen (REQ-128), Entscheidung danach. Qwen3-4B-Instruct-2507 bleibt Startkandidat, weil seine Werte und der Aufbau besser belegt sind.

## Qwen4 (Stand 15.12.2026)
Qwen4 gibt es. Laut [Hugging-Face-Blog](https://huggingface.co/blog/qwen4) (4.12.2026) ist bisher nur **Qwen4-35B-A3B** veröffentlicht: Mixture-of-Experts, ca. 35 Mrd. Hauptparameter, ca. 3,8 Mrd. aktiv je Token, mit Embedding-Tabelle ca. 56 bis 57 Mrd. insgesamt, 1 Mio. Token Kontext, Text/Bild/Video, Apache-2.0, schaltbarer Denkaufwand (`off` bis `xhigh`). Hybrid-Attention (Gated DeltaNet plus Sparse Attention) dürfte den KV-Cache bei langem Kontext deutlich verkleinern; Zahlen dazu stehen im Blog nicht.
Gegen den Einsatz auf dem Zielprofil (8 Kerne, 32 GB, ohne GPU) spricht: Ein kleines Qwen4 (unter 10 Mrd.) ist in den gelesenen Quellen nicht genannt; ein Q4-Build wird von einer Drittquelle ([TechResearch](https://techresearchonline.com/news/qwen4-open-weight-model/)) mit ca. 36 GB angegeben (nicht gegen Ollama oder Hugging Face geprüft), passt also nicht neben Datenbank und Anwendung in 32 GB. Das offizielle Repo [QwenLM/Qwen3.8](https://github.com/QwenLM/Qwen3.8) (Stand 15.11.2026) kennt Qwen4 noch nicht. Auch Qwen3.8-27B ist dicht und für das Profil zu groß.
Empfehlung bleibt Qwen3-4B-Instruct-2507; neu bewerten, sobald ein kleines Qwen4 erscheint (laut Drittquelle nur angekündigt, ohne Namen oder Datum). Nicht geprüft: Modellkarte von Qwen4-35B-A3B selbst, tatsächliche Größe der GGUF-Dateien, Aktualität der Qwen3.5/3.6-Reihen für kleine Größen.

## Nicht belegt
- Antwortzeit auf 8 Kernen ohne GPU bei langem Kontext (Verarbeitung des Prompts dürfte der Engpass sein) und Qualität des Modells bei 64K bis 128K Kontext: keine Messung, keine Quelle gelesen.
- Gewichtsgröße quantisiert für Qwen3-4B (nur Gemma-Zahlen oben).
- Ob quantisierter V-Cache Flash Attention voraussetzt: in der gelesenen Doku nicht erwähnt.
- Auswirkung der KV-Quantisierung auf die Antwortqualität.

## Abweichungen
Keine.
