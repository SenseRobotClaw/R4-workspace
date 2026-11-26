import { PictureObserver } from '../platform/r4/survival-extension';
import { R4RobotAdapter } from '../platform/r4/robot-adapter';
const observer = new PictureObserver();
const audio = new R4RobotAdapter();
export const observePictureBoard = () => observer.observeLetters();
export const playPictureAudio = (uri: string) => audio.playAudio(uri);
