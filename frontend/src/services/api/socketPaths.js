"use strict";
/**
 * 套接字路径配置 - 统一前后端使用的套接字路径
 *
 * 与后端 backend/internal/ipc/types.go 保持一致
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.SOCKET_PATHS = void 0;
exports.getSocketPath = getSocketPath;
exports.isValidSocketPath = isValidSocketPath;
exports.getAllSocketPaths = getAllSocketPaths;
// Unix Domain Socket 路径
exports.SOCKET_PATHS = {
    // Vue3应用使用的套接字路径
    VUE3: '/tmp/goditing-vue3.sock',
    // Electron主进程使用的套接字路径
    ELECTRON: '/tmp/goditing-electron.sock'
};
/**
 * 根据环境获取正确的套接字路径
 */
function getSocketPath(environment) {
    switch (environment) {
        case 'vue3-dev':
            return exports.SOCKET_PATHS.VUE3;
        case 'electron':
            return exports.SOCKET_PATHS.ELECTRON;
        default:
            throw new Error(`Unsupported environment for socket connection: ${environment}`);
    }
}
/**
 * 检查套接字路径是否有效
 */
function isValidSocketPath(path) {
    return Object.values(exports.SOCKET_PATHS).includes(path);
}
/**
 * 获取所有支持的套接字路径
 */
function getAllSocketPaths() {
    return Object.values(exports.SOCKET_PATHS);
}
