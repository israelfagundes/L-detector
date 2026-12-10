# L-detector: desenho

Status: aprovado em 2026-12-10, com o acréscimo do painel de ajustes e do modo debug.

## Intenção
Em calls (Zoom, Meet etc.), cobrir o rosto com uma imagem escolhida pelo Israel enquanto ele faz um "L" com qualquer uma das mãos. Deve ser rápido e estável; não precisa ser perfeito. Disparar sem querer seria um problema, embora ele raramente mostre as mãos em call.

## Fora do escopo
Outros gestos, várias imagens ao mesmo tempo, GIF animado, áudio, Windows/macOS, instalador.

## Abordagens
1. **Escolhida: app Electron.** Janela com prévia, TensorFlow.js na GPU, ffmpeg escreve na webcam virtual. Custo: memória.
2. Só terminal, em Node. Sem janela; TensorFlow na CPU e `tfjs-node` sem atualização desde jan/2025.
3. Página + OBS. Menos código; dois programas para abrir em toda call.

## Restrições verificadas
- v4l2loopback 0.15.4 cria `/dev/video10` ("L-detector", `exclusive_caps=1`). Escrita em yuv420p 1280x720 a 30 fps e leitura testadas.
- As duas câmeras entregam 1280x720 a 30 fps em MJPG.
- TypeScript e TensorFlow são requisitos do Israel.

## Funcionamento
câmera -> canvas (vídeo + imagem) -> ffmpeg -> /dev/video10
       \-> TensorFlow.js (mãos e rosto) -> "mostrar?" e posição do rosto

- Vídeo e detecção correm separados: detecção lenta não trava o vídeo.
- **Modelos:** `@tensorflow-models/hand-pose-detection` (até 2 mãos) e `face-detection`, runtime tfjs, arquivos locais (funciona offline; a imagem da câmera não sai da máquina).
- **"L":** polegar e indicador esticados, 50 a 130 graus entre si, outros três dedos fechados; qualquer mão; rotação conforme o painel.
- **Estabilidade:** "L" por ~0,1 s para mostrar; ~0,3 s sem "L" para esconder. Meta: menos de 0,3 s do gesto à imagem.
- **Rosto:** rastreado sempre, para a imagem já surgir no lugar; posição suavizada. Se o rosto se perder, usa a última posição por até 1 s e depois esconde. Com várias pessoas, usa o maior rosto.
- **Imagem:** PNG, JPG ou WebP, com transparência; mantém proporção, ~1,4x a altura do rosto.
- **Saída:** 1280x720, 30 fps, sem espelhar.

## Janela
Prévia (espelhada), seletor de câmera, botão de escolher imagem, estado da webcam virtual. Lembra câmera e imagem. Minimizada, continua transmitindo; fechada, para.

## Painel de ajustes
Pedido do Israel: ajustar parâmetros com o app rodando e um checkbox de debug. Os controles e valores abaixo são propostas nossas. Mudanças valem na hora, sem reiniciar, e ficam salvas; um botão restaura os padrões.

| Parâmetro | Faixa | Padrão |
|---|---|---|
| Direção do indicador (0 = para cima) | -180 a 180 graus | 0 |
| Tolerância de rotação em torno dela | 10 a 180 graus | 180 (qualquer rotação) |
| Ângulo mínimo / máximo entre polegar e indicador | 20 a 160 graus | 50 / 130 |
| Duração do gesto para mostrar | 0 a 2000 ms | 100 ms |
| Tempo sem gesto para esconder | 0 a 2000 ms | 300 ms |
| Confiança mínima da mão | 0 a 1 | 0,5 |
| Tamanho da imagem em relação ao rosto | 0,5 a 3x | 1,4x |
| Suavização da posição | 0 a 0,95 | 0,5 |

**Checkbox de debug** (desligado por padrão): desenha na prévia a caixa do rosto, os 21 pontos de cada mão, e por mão os dedos esticados, ângulo, rotação e se é "L" ou por que não; mais o progresso da duração do gesto, fps do vídeo e tempo de detecção. **Nunca entra no vídeo da webcam virtual**: é desenhado em um canvas separado.

## Erros
Sem imagem escolhida: passa o vídeo normal. Câmera ocupada, `/dev/video10` ausente ou ffmpeg encerrado: mensagem na janela dizendo o que fazer.

## Testes
Automáticos: regra do "L" (incluindo rotação e parâmetros), temporização e validação dos ajustes salvos. Verificar que o debug não aparece na saída. Manuais, com a câmera: gesto com cada mão, latência, fps e a webcam aparecendo no Chromium e no Zoom.

## A cargo de quem constrói
Ferramenta de build, visual da janela, ajuste fino dos limites acima.
