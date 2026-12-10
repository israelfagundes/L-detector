# L-detector

Faça um "L" com a mão e uma imagem cobre seu rosto na call. O app lê sua câmera e publica o resultado como a webcam **L-detector**, que você seleciona no Meet, Zoom etc.

Tudo roda no seu computador. A internet só é usada no primeiro início, para baixar os modelos.

## Instalação (Arch Linux, uma vez)

```bash
sudo pacman -S --needed linux-headers v4l2loopback-dkms ffmpeg
echo 'options v4l2loopback video_nr=10 card_label="L-detector" exclusive_caps=1' | sudo tee /etc/modprobe.d/v4l2loopback.conf
echo v4l2loopback | sudo tee /etc/modules-load.d/v4l2loopback.conf
sudo modprobe v4l2loopback
npm install
```

## Uso

```bash
npm start
```

1. Escolha a câmera e a imagem.
2. Na call, selecione a câmera **L-detector**. Ela só aparece com o app aberto, então abra o app antes; se a call já estava aberta, recarregue a página.
3. Faça o "L": polegar e indicador abertos, os outros dedos fechados.

Pode minimizar a janela. Fechá-la encerra a transmissão.

Os ajustes valem na hora e ficam salvos. O **Debug** mostra na prévia o que o TensorFlow reconhece e nunca aparece na call. A prévia é espelhada; a call recebe o vídeo normal.

## Desenvolvimento

```bash
npm test
npm run typecheck
```
