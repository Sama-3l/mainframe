import { listDevices } from './src'
import { getMediaDateInfo, listMedia } from './src/media';
import { checkPairingTokens, isPairingOpen, pairingSettings } from './src/pairing';
import { checkSessions, deleteSessions } from './src/upload';

const res = listDevices();
// checkPairingTokens();
// pairingSettings();
// checkSessions();
console.log(listMedia());
console.log(getMediaDateInfo());
// deleteSessions();
// checkSessions();
console.log(res);