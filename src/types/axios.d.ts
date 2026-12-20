import 'axios';

declare module 'axios' {
  export interface AxiosRequestConfig {
    skipAuthRefresh?: boolean;
    __retried?: boolean;
    __fallbackTried?: boolean;
  }
}
