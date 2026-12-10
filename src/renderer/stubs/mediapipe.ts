// Os pacotes de detecção importam @mediapipe/* mesmo usando só o TensorFlow.js,
// e esses módulos não exportam ESM. O runtime "mediapipe" nunca é usado aqui.
export class Hands {}
export class FaceDetection {}
