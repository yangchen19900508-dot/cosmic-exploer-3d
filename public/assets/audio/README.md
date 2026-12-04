# 自定义科普真人配音目录 (`public/assets/audio/`)

将 MP3 真人/AI 广播级配音放入本目录，点击天体科普卡片的“语音播报”按钮时，会优先加载对应 MP3，若不存在则自动平滑回退到浏览器内置 `Web Speech API` 中文语音：

- `sun.mp3`, `mercury.mp3`, `venus.mp3`, `earth.mp3`, `moon.mp3`, `mars.mp3`, `jupiter.mp3`, `saturn.mp3`, `uranus.mp3`, `neptune.mp3`
- 深空天体（第 3 阶段）：`milky_way.mp3`, `andromeda.mp3`, `lmc.mp3`, `smc.mp3`, `sgr_a.mp3`, `m87.mp3`, `pillars.mp3`, `pulsar.mp3`
