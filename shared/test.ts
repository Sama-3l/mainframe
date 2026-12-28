import { listDevices } from './src'
import { deleteAllMedia, getMediaDateInfo, listMedia } from './src/media';
import { checkPairingTokens, isPairingOpen, pairingSettings, resetPair, unpair } from './src/pairing';
import { checkSessions, deleteSessions } from './src/upload';

const res = listDevices();
checkPairingTokens();
// pairingSettings();
// checkSessions();
// resetPair();
// deleteAllMedia();
console.log(listMedia());
console.log(getMediaDateInfo());
// deleteSessions();
// checkSessions();
console.log(res);