/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface DerivAccount {
  loginid: string;
  balance: number;
  currency: string;
  email: string;
  isVirtual: boolean;
}

export interface DerivOptionsAccount {
  account_id: string;
  balance: number;
  currency: string;
  account_type: 'demo' | 'real' | string;
  status?: string;
  group?: string;
}

export interface DerivTick {
  symbol: string;
  quote: number;
  epoch: number;
  pipSize?: number;
}

export interface DerivTickHistory {
  symbol: string;
  prices: number[];
  times: number[];
  pipSize?: number;
}

export interface DerivOpenContract {
  contractId: number | string;
  isSold: boolean;
  isExpired: boolean;
  status: 'won' | 'lost' | 'open';
  profit: number;
  payout: number;
  buyPrice: number;
  barrier?: string;
  exitTick?: number;
  longcode?: string;
}

export interface BuyContractRequest {
  contractType: string;
  symbol: string;
  amount: number;
  duration: number;
  barrier?: number;
}

export type DerivConnectionStatus = 'disconnected' | 'connecting' | 'connected' | 'authorized' | 'error';

export type DerivApiMode = 'options_pat' | 'legacy_v3';

export const DERIV_WS_HOSTS = [
  'ws.derivws.com',
  'green.derivws.com',
  'blue.derivws.com',
  'ws.binaryws.com',
] as const;

export const DERIV_OPTIONS_API_BASE = 'https://api.derivws.com';

export type DerivWsHost = (typeof DERIV_WS_HOSTS)[number];
export type DerivEndpointPreference = 'auto' | DerivWsHost;

export function detectDerivApiMode(token: string, appId: string): DerivApiMode {
  const cleanToken = token.replace(/[\r\n\s]+/g, '').trim();
  const cleanAppId = appId.trim();
  if (cleanToken.startsWith('pat_') || !/^\d+$/.test(cleanAppId)) {
    return 'options_pat';
  }
  return 'legacy_v3';
}

export function validateDerivCredentials(
  token: string,
  appId: string
): {
  valid: boolean;
  cleanToken: string;
  cleanAppId: string;
  apiMode: DerivApiMode;
  error?: string;
} {
  const cleanAppId = appId.trim();
  const cleanToken = token.replace(/[\r\n\s]+/g, '').trim();
  const apiMode = detectDerivApiMode(cleanToken, cleanAppId);

  if (!cleanAppId || !/^[A-Za-z0-9_-]{2,64}$/.test(cleanAppId) || cleanAppId === '0') {
    return {
      valid: false,
      cleanToken,
      cleanAppId,
      apiMode,
      error:
        'Please paste your valid Deriv App ID (for example: your alphanumeric App ID from developers.deriv.com or a numeric legacy App ID like 1089).',
    };
  }

  if (!cleanToken || cleanToken.length < 8) {
    return {
      valid: false,
      cleanToken,
      cleanAppId,
      apiMode,
      error:
        'Please paste a valid Deriv API Token or Personal Access Token (pat_...) with Read & Trade scopes enabled.',
    };
  }

  return {
    valid: true,
    cleanToken,
    cleanAppId,
    apiMode,
  };
}

export function buildDerivWsUrl(appId: string, host: string = DERIV_WS_HOSTS[0]): string {
  const safeHost = host.trim() || DERIV_WS_HOSTS[0];
  return `wss://${safeHost}/websockets/v3?app_id=${encodeURIComponent(appId.trim())}`;
}

export function getDerivWsEndpoints(
  appId: string,
  preference: DerivEndpointPreference = 'auto'
): string[] {
  const cleanId = appId.trim();
  if (preference === 'auto') {
    return DERIV_WS_HOSTS.map((host) => buildDerivWsUrl(cleanId, host));
  }
  const orderedHosts = [preference, ...DERIV_WS_HOSTS.filter((h) => h !== preference)];
  return orderedHosts.map((host) => buildDerivWsUrl(cleanId, host));
}

async function parseErrorResponse(res: Response): Promise<string> {
  const text = await res.text().catch(() => '');
  if (!text) return `HTTP ${res.status} ${res.statusText || 'Error'}`;
  try {
    const parsed = JSON.parse(text);
    if (Array.isArray(parsed.errors) && parsed.errors.length > 0) {
      const first = parsed.errors[0];
      return first.message || first.code || text;
    }
    if (parsed.error?.message) return parsed.error.message;
    if (typeof parsed.message === 'string') return parsed.message;
  } catch {
    // plain text error (e.g. "Invalid or expired token")
  }
  return text.trim();
}

class DerivApiService {
  private ws: WebSocket | null = null;
  private pingInterval: ReturnType<typeof setInterval> | null = null;
  private connectTimeout: ReturnType<typeof setTimeout> | null = null;
  private activeToken: string | null = null;
  private activeAppId: string = '1089';
  private activeMode: DerivApiMode = 'legacy_v3';
  private nextReqId: number = 1;
  private connectSessionId: number = 0;
  private endpointQueue: string[] = [];
  private attemptedEndpoints: string[] = [];
  private hasOpenedCurrentSocket: boolean = false;
  private currentTickSubId: string | null = null;
  private activeSubscribedSymbol: string | null = null;
  private pendingBuyHandlers: Map<
    number,
    {
      resolve: (c: DerivOpenContract) => void;
      reject: (err: Error) => void;
      amount: number;
      timer: ReturnType<typeof setTimeout>;
    }
  > = new Map();
  private pendingProposalHandlers: Map<
    number,
    {
      resolve: (proposalId: string) => void;
      reject: (err: Error) => void;
      timer: ReturnType<typeof setTimeout>;
    }
  > = new Map();

  public status: DerivConnectionStatus = 'disconnected';
  public account: DerivAccount | null = null;
  public optionsAccounts: DerivOptionsAccount[] = [];
  public apiMode: DerivApiMode = 'legacy_v3';
  public errorMessage: string | null = null;
  public connectedAppId: string | null = null;
  public activeEndpoint: string | null = null;

  private onStatusChangeCallbacks: Set<(status: DerivConnectionStatus) => void> = new Set();
  private onAccountCallbacks: Set<(account: DerivAccount | null) => void> = new Set();
  private onOptionsAccountsCallbacks: Set<(accounts: DerivOptionsAccount[]) => void> = new Set();
  private onTickCallbacks: Set<(tick: DerivTick) => void> = new Set();
  private onHistoryCallbacks: Set<(history: DerivTickHistory) => void> = new Set();
  private onContractCallbacks: Set<(contract: DerivOpenContract) => void> = new Set();
  private onErrorCallbacks: Set<(err: string | null) => void> = new Set();
  private onEndpointCallbacks: Set<(endpoint: string | null) => void> = new Set();
  private onModeCallbacks: Set<(mode: DerivApiMode) => void> = new Set();

  public subscribeStatus(cb: (status: DerivConnectionStatus) => void): () => void {
    this.onStatusChangeCallbacks.add(cb);
    return () => this.onStatusChangeCallbacks.delete(cb);
  }

  public subscribeAccount(cb: (account: DerivAccount | null) => void): () => void {
    this.onAccountCallbacks.add(cb);
    return () => this.onAccountCallbacks.delete(cb);
  }

  public subscribeOptionsAccounts(cb: (accounts: DerivOptionsAccount[]) => void): () => void {
    this.onOptionsAccountsCallbacks.add(cb);
    return () => this.onOptionsAccountsCallbacks.delete(cb);
  }

  public subscribeTick(cb: (tick: DerivTick) => void): () => void {
    this.onTickCallbacks.add(cb);
    return () => this.onTickCallbacks.delete(cb);
  }

  public subscribeHistory(cb: (history: DerivTickHistory) => void): () => void {
    this.onHistoryCallbacks.add(cb);
    return () => this.onHistoryCallbacks.delete(cb);
  }

  public subscribeContract(cb: (contract: DerivOpenContract) => void): () => void {
    this.onContractCallbacks.add(cb);
    return () => this.onContractCallbacks.delete(cb);
  }

  public subscribeError(cb: (err: string | null) => void): () => void {
    this.onErrorCallbacks.add(cb);
    return () => this.onErrorCallbacks.delete(cb);
  }

  public subscribeEndpoint(cb: (endpoint: string | null) => void): () => void {
    this.onEndpointCallbacks.add(cb);
    return () => this.onEndpointCallbacks.delete(cb);
  }

  public subscribeMode(cb: (mode: DerivApiMode) => void): () => void {
    this.onModeCallbacks.add(cb);
    return () => this.onModeCallbacks.delete(cb);
  }

  private setStatus(status: DerivConnectionStatus) {
    this.status = status;
    this.onStatusChangeCallbacks.forEach((cb) => cb(status));
  }

  private emitError(message: string | null) {
    this.errorMessage = message;
    this.onErrorCallbacks.forEach((cb) => cb(message));
  }

  private emitEndpoint(endpoint: string | null) {
    this.activeEndpoint = endpoint;
    this.onEndpointCallbacks.forEach((cb) => cb(endpoint));
  }

  private emitMode(mode: DerivApiMode) {
    this.apiMode = mode;
    this.activeMode = mode;
    this.onModeCallbacks.forEach((cb) => cb(mode));
  }

  private emitOptionsAccounts(accounts: DerivOptionsAccount[]) {
    this.optionsAccounts = accounts;
    this.onOptionsAccountsCallbacks.forEach((cb) => cb(accounts));
  }

  public connect(
    token: string,
    appId: string = '1089',
    endpointPreference: DerivEndpointPreference = 'auto',
    preferredAccountId?: string
  ) {
    const check = validateDerivCredentials(token, appId);
    if (!check.valid) {
      this.teardownActiveSocket();
      this.account = null;
      this.onAccountCallbacks.forEach((cb) => cb(null));
      this.emitOptionsAccounts([]);
      this.emitEndpoint(null);
      this.emitMode(check.apiMode);
      this.emitError(check.error || 'Invalid Deriv credentials.');
      this.setStatus('error');
      return;
    }

    this.connectSessionId += 1;
    const sessionId = this.connectSessionId;

    this.teardownActiveSocket();
    this.account = null;
    this.onAccountCallbacks.forEach((cb) => cb(null));

    this.activeToken = check.cleanToken;
    this.activeAppId = check.cleanAppId;
    this.connectedAppId = check.cleanAppId;
    this.emitMode(check.apiMode);
    this.emitError(null);
    this.setStatus('connecting');

    if (check.apiMode === 'options_pat') {
      void this.connectOptionsPat(sessionId, check.cleanToken, check.cleanAppId, preferredAccountId);
    } else {
      this.emitOptionsAccounts([]);
      this.endpointQueue = getDerivWsEndpoints(this.activeAppId, endpointPreference);
      this.attemptedEndpoints = [];
      this.openNextLegacyEndpoint();
    }
  }

  public switchOptionsAccount(accountId: string) {
    if (!this.activeToken || !this.activeAppId || this.activeMode !== 'options_pat') return;
    this.connect(this.activeToken, this.activeAppId, 'auto', accountId);
  }

  private async connectOptionsPat(
    sessionId: number,
    token: string,
    appId: string,
    preferredAccountId?: string
  ) {
    const headers: Record<string, string> = {
      Authorization: `Bearer ${token}`,
      'Deriv-App-ID': appId,
      'Content-Type': 'application/json',
    };

    try {
      this.emitEndpoint(`${DERIV_OPTIONS_API_BASE}/trading/v1/options/accounts`);
      const accountsRes = await fetch(`${DERIV_OPTIONS_API_BASE}/trading/v1/options/accounts`, {
        method: 'GET',
        headers,
      });

      if (this.connectSessionId !== sessionId) return;

      if (!accountsRes.ok) {
        const msg = await parseErrorResponse(accountsRes);
        this.emitEndpoint(null);
        this.emitError(
          `[HTTP ${accountsRes.status}] ${msg}. Check that your Deriv App ID (${appId}) and Personal Access Token (pat_...) are valid and have Read & Trade scopes.`
        );
        this.setStatus('error');
        return;
      }

      const accountsJson = await accountsRes.json();
      const accounts: DerivOptionsAccount[] = Array.isArray(accountsJson?.data)
        ? accountsJson.data
        : [];

      if (accounts.length === 0) {
        this.emitOptionsAccounts([]);
        this.emitEndpoint(null);
        this.emitError(
          'No Deriv Options account found for this token. Create a Demo or Real Options account on Deriv first, then reconnect.'
        );
        this.setStatus('error');
        return;
      }

      this.emitOptionsAccounts(accounts);

      const selected =
        (preferredAccountId && accounts.find((a) => a.account_id === preferredAccountId)) ||
        accounts.find((a) => a.account_type === 'demo') ||
        accounts[0];

      // Step 2: Request single-use OTP WebSocket URL
      this.emitEndpoint(
        `${DERIV_OPTIONS_API_BASE}/trading/v1/options/accounts/${selected.account_id}/otp`
      );
      const otpRes = await fetch(
        `${DERIV_OPTIONS_API_BASE}/trading/v1/options/accounts/${encodeURIComponent(selected.account_id)}/otp`,
        {
          method: 'POST',
          headers,
        }
      );

      if (this.connectSessionId !== sessionId) return;

      if (!otpRes.ok) {
        const msg = await parseErrorResponse(otpRes);
        this.emitEndpoint(null);
        this.emitError(
          `[HTTP ${otpRes.status}] Failed to obtain WebSocket OTP for account ${selected.account_id}: ${msg}`
        );
        this.setStatus('error');
        return;
      }

      const otpJson = await otpRes.json();
      const otpWsUrl: string | undefined = otpJson?.data?.url;
      if (!otpWsUrl || !otpWsUrl.startsWith('wss://')) {
        this.emitEndpoint(null);
        this.emitError('Deriv OTP response did not include a valid wss:// WebSocket URL.');
        this.setStatus('error');
        return;
      }

      this.openOptionsOtpWebSocket(sessionId, otpWsUrl, selected);
    } catch (err: unknown) {
      if (this.connectSessionId !== sessionId) return;
      const msg = err instanceof Error ? err.message : String(err);
      this.emitEndpoint(null);
      this.emitError(
        `Failed to connect to Deriv Options API (${DERIV_OPTIONS_API_BASE}): ${msg}`
      );
      this.setStatus('error');
    }
  }

  private openOptionsOtpWebSocket(
    sessionId: number,
    otpWsUrl: string,
    selectedAccount: DerivOptionsAccount
  ) {
    // Strip otp token in display string for privacy
    const displayEndpoint = otpWsUrl.replace(/otp=[^&]+/, 'otp=***');
    this.emitEndpoint(displayEndpoint);
    this.hasOpenedCurrentSocket = false;

    try {
      const socket = new WebSocket(otpWsUrl);
      this.ws = socket;

      this.clearConnectTimeout();
      this.connectTimeout = setTimeout(() => {
        if (this.ws !== socket || this.connectSessionId !== sessionId) return;
        this.cleanupSocket(socket);
        this.emitError(
          `Connection to Deriv Options WebSocket (${displayEndpoint}) timed out.`
        );
        this.setStatus('error');
      }, 10000);

      socket.onopen = () => {
        if (this.ws !== socket || this.connectSessionId !== sessionId) return;
        this.hasOpenedCurrentSocket = true;
        this.clearConnectTimeout();
        this.emitError(null);
        this.account = {
          loginid: selectedAccount.account_id,
          balance: Number(selectedAccount.balance || 0),
          currency: selectedAccount.currency || 'USD',
          email: '',
          isVirtual: selectedAccount.account_type === 'demo',
        };
        this.setStatus('authorized');
        this.onAccountCallbacks.forEach((cb) => cb(this.account));
        this.startPing();
        this.send({ balance: 1, subscribe: 1 });
      };

      socket.onmessage = (event) => {
        if (this.ws !== socket || this.connectSessionId !== sessionId) return;
        this.handleMessage(event.data, socket);
      };

      socket.onerror = () => {
        if (this.ws !== socket || this.connectSessionId !== sessionId) return;
        this.clearConnectTimeout();
        this.emitError(
          `WebSocket error on Deriv Options session (${selectedAccount.account_id}). Please reconnect.`
        );
        this.setStatus('error');
      };

      socket.onclose = (event) => {
        if (this.ws !== socket || this.connectSessionId !== sessionId) return;
        this.clearConnectTimeout();
        this.stopPing();
        this.rejectAllPending('Deriv WebSocket connection closed.');

        if (this.status !== 'error') {
          if (!event.wasClean && event.code !== 1000) {
            const reasonDetail = event.reason ? `: ${event.reason}` : '';
            const isCode1008 = event.code === 1008;
            this.emitError(
              `Deriv WebSocket closed (Code ${event.code}${reasonDetail}). ${
                isCode1008
                  ? 'Deriv session token rate-limit or expired OTP. Click Reconnect below to refresh your OTP token.'
                  : 'Please reconnect to refresh your session.'
              }`
            );
            this.setStatus('error');
          } else {
            this.setStatus('disconnected');
          }
        }
      };
    } catch (err: unknown) {
      this.clearConnectTimeout();
      const message = err instanceof Error ? err.message : String(err);
      this.emitError(message);
      this.setStatus('error');
    }
  }

  private openNextLegacyEndpoint() {
    const nextUrl = this.endpointQueue.shift();
    if (!nextUrl) {
      const hostsTried = this.attemptedEndpoints
        .map((u) => {
          try {
            return new URL(u).host;
          } catch {
            return u;
          }
        })
        .join(', ');

      this.emitEndpoint(null);
      this.emitError(
        `Unable to open Deriv WebSocket for App ID ${this.activeAppId} across ${hostsTried || 'Deriv servers'}. ` +
          `If you created your App ID on developers.deriv.com, make sure your Personal Access Token (pat_...) is pasted below so the app uses api.derivws.com.`
      );
      this.setStatus('error');
      return;
    }

    this.attemptedEndpoints.push(nextUrl);
    this.hasOpenedCurrentSocket = false;
    this.emitEndpoint(nextUrl);

    try {
      const socket = new WebSocket(nextUrl);
      this.ws = socket;

      this.clearConnectTimeout();
      this.connectTimeout = setTimeout(() => {
        if (this.ws !== socket) return;
        this.cleanupSocket(socket);
        if (!this.hasOpenedCurrentSocket && this.endpointQueue.length > 0) {
          this.openNextLegacyEndpoint();
          return;
        }
        this.emitError(
          `Connection to Deriv (${new URL(nextUrl).host}, App ID ${this.activeAppId}) timed out. Check your App ID, internet connection, or firewall.`
        );
        this.setStatus('error');
      }, 7500);

      let handledHandshakeFailure = false;
      const failBeforeOpen = () => {
        if (this.ws !== socket || handledHandshakeFailure || this.hasOpenedCurrentSocket) return;
        handledHandshakeFailure = true;
        this.clearConnectTimeout();
        this.cleanupSocket(socket);

        if (this.endpointQueue.length > 0) {
          this.openNextLegacyEndpoint();
          return;
        }

        const hostsTried = this.attemptedEndpoints
          .map((u) => {
            try {
              return new URL(u).host;
            } catch {
              return u;
            }
          })
          .join(', ');

        this.emitEndpoint(null);
        this.emitError(
          `WebSocket handshake failed connecting to Deriv (App ID ${this.activeAppId}) on ${hostsTried}. ` +
            `Cloudflare or the network blocked the wss:// handshake (e.g. HTTP 520).`
        );
        this.setStatus('error');
      };

      socket.onopen = () => {
        if (this.ws !== socket) return;
        this.hasOpenedCurrentSocket = true;
        this.setStatus('connected');
        this.startPing();
        if (this.activeToken) {
          this.send({ authorize: this.activeToken });
        }
      };

      socket.onmessage = (event) => {
        if (this.ws !== socket) return;
        this.handleMessage(event.data, socket);
      };

      socket.onerror = () => {
        if (this.ws !== socket) return;
        if (!this.hasOpenedCurrentSocket) {
          failBeforeOpen();
          return;
        }
        this.clearConnectTimeout();
        this.emitError(`Deriv WebSocket connection error (App ID ${this.activeAppId}). Please reconnect.`);
        this.setStatus('error');
      };

      socket.onclose = (event) => {
        if (this.ws !== socket) return;
        if (!this.hasOpenedCurrentSocket) {
          failBeforeOpen();
          return;
        }
        this.clearConnectTimeout();
        this.stopPing();
        this.rejectAllPending('Deriv WebSocket connection closed.');

        if (this.status !== 'error') {
          if (!event.wasClean && event.code !== 1000) {
            this.emitError(
              `Deriv connection closed unexpectedly (Code ${event.code}${event.reason ? `: ${event.reason}` : ''}). Verify App ID ${this.activeAppId} and API token.`
            );
            this.setStatus('error');
          } else {
            this.setStatus('disconnected');
          }
        }
      };
    } catch (err: unknown) {
      this.clearConnectTimeout();
      const message = err instanceof Error ? err.message : String(err);
      this.emitError(message);
      this.setStatus('error');
    }
  }

  private clearConnectTimeout() {
    if (this.connectTimeout) {
      clearTimeout(this.connectTimeout);
      this.connectTimeout = null;
    }
  }

  private cleanupSocket(socket: WebSocket) {
    socket.onopen = null;
    socket.onmessage = null;
    socket.onerror = null;
    socket.onclose = null;
    try {
      socket.close();
    } catch {
      // ignore
    }
    if (this.ws === socket) {
      this.ws = null;
    }
  }

  private teardownActiveSocket() {
    this.clearConnectTimeout();
    this.stopPing();
    this.endpointQueue = [];
    this.rejectAllPending('Disconnected from Deriv API.');
    if (this.ws) {
      this.cleanupSocket(this.ws);
    }
  }

  private rejectAllPending(reason: string) {
    this.pendingBuyHandlers.forEach((handler) => {
      clearTimeout(handler.timer);
      handler.reject(new Error(reason));
    });
    this.pendingBuyHandlers.clear();

    this.pendingProposalHandlers.forEach((handler) => {
      clearTimeout(handler.timer);
      handler.reject(new Error(reason));
    });
    this.pendingProposalHandlers.clear();
  }

  public disconnect() {
    this.connectSessionId += 1;
    this.teardownActiveSocket();
    this.account = null;
    this.connectedAppId = null;
    this.emitOptionsAccounts([]);
    this.emitEndpoint(null);
    this.setStatus('disconnected');
    this.onAccountCallbacks.forEach((cb) => cb(null));
  }

  private startPing() {
    this.stopPing();
    this.pingInterval = setInterval(() => {
      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        this.send({ ping: 1 });
      }
    }, 20000);
  }

  private stopPing() {
    if (this.pingInterval) {
      clearInterval(this.pingInterval);
      this.pingInterval = null;
    }
  }

  public send(data: Record<string, unknown>): number {
    const reqId = this.nextReqId++;
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ ...data, req_id: reqId }));
    }
    return reqId;
  }

  public subscribeTicks(symbol: string) {
    this.activeSubscribedSymbol = symbol;
    if (this.currentTickSubId) {
      this.send({ forget: this.currentTickSubId });
      this.currentTickSubId = null;
    } else {
      this.send({ forget_all: 'ticks' });
    }
    this.send({
      ticks_history: symbol,
      adjust_start_time: 1,
      count: 100,
      end: 'latest',
      style: 'ticks',
      subscribe: 1,
    });
  }

  public pollOpenContract(contractId: string | number) {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    this.send({
      proposal_open_contract: 1,
      contract_id: contractId,
    });
  }

  private requestProposal(req: BuyContractRequest): Promise<string> {
    return new Promise((resolve, reject) => {
      if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
        reject(new Error('Deriv WebSocket is not connected.'));
        return;
      }
      const payload: Record<string, unknown> = {
        proposal: 1,
        amount: req.amount,
        basis: 'stake',
        contract_type: req.contractType,
        currency: this.account?.currency || 'USD',
        duration: req.duration,
        duration_unit: 't',
        underlying_symbol: req.symbol,
        ...(req.barrier !== undefined ? { barrier: String(req.barrier) } : {}),
      };

      const reqId = this.send(payload);
      const timer = setTimeout(() => {
        if (this.pendingProposalHandlers.has(reqId)) {
          this.pendingProposalHandlers.delete(reqId);
          reject(new Error('Deriv price proposal timed out after 8s.'));
        }
      }, 8000);

      this.pendingProposalHandlers.set(reqId, { resolve, reject, timer });
    });
  }

  public async buyContract(req: BuyContractRequest): Promise<DerivOpenContract> {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      throw new Error('Deriv WebSocket is not connected.');
    }
    if (!this.account) {
      throw new Error('Not authorized with Deriv. Please connect your App ID & API token first.');
    }

    if (this.activeMode === 'options_pat') {
      // Two-step Proposal -> Buy -> Subscribe Open Contract (required for api.derivws.com)
      const proposalId = await this.requestProposal(req);
      const buyResult = await new Promise<DerivOpenContract>((resolve, reject) => {
        if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
          reject(new Error('Deriv WebSocket is not connected.'));
          return;
        }
        const reqId = this.send({
          buy: proposalId,
          price: req.amount,
        });
        const timer = setTimeout(() => {
          if (this.pendingBuyHandlers.has(reqId)) {
            this.pendingBuyHandlers.delete(reqId);
            reject(new Error('Deriv contract purchase timed out after 10s.'));
          }
        }, 10000);

        this.pendingBuyHandlers.set(reqId, {
          resolve,
          reject,
          amount: req.amount,
          timer,
        });
      });

      this.send({
        proposal_open_contract: 1,
        contract_id: buyResult.contractId,
        subscribe: 1,
      });

      return buyResult;
    }

    // Legacy v3 direct buy + subscribe
    return new Promise((resolve, reject) => {
      const payload: Record<string, unknown> = {
        buy: 1,
        price: req.amount,
        parameters: {
          amount: req.amount,
          basis: 'stake',
          contract_type: req.contractType,
          currency: this.account?.currency || 'USD',
          duration: req.duration,
          duration_unit: 't',
          symbol: req.symbol,
          ...(req.barrier !== undefined ? { barrier: String(req.barrier) } : {}),
        },
        subscribe: 1,
      };

      const reqId = this.send(payload);
      const timer = setTimeout(() => {
        if (this.pendingBuyHandlers.has(reqId)) {
          this.pendingBuyHandlers.delete(reqId);
          reject(new Error('Deriv contract purchase timed out after 10s.'));
        }
      }, 10000);

      this.pendingBuyHandlers.set(reqId, {
        resolve,
        reject,
        amount: req.amount,
        timer,
      });
    });
  }

  private handleMessage(raw: string, socket: WebSocket) {
    try {
      const data = JSON.parse(raw);
      const reqId = typeof data.req_id === 'number' ? data.req_id : null;

      if (data.error) {
        const errCode = data.error.code ? `[${data.error.code}] ` : '';
        const errText = `${errCode}${data.error.message || 'Unknown Deriv API error'}`;

        if (reqId !== null && this.pendingProposalHandlers.has(reqId)) {
          const handler = this.pendingProposalHandlers.get(reqId)!;
          clearTimeout(handler.timer);
          this.pendingProposalHandlers.delete(reqId);
          handler.reject(new Error(errText));
          return;
        }

        if (reqId !== null && this.pendingBuyHandlers.has(reqId)) {
          const handler = this.pendingBuyHandlers.get(reqId)!;
          clearTimeout(handler.timer);
          this.pendingBuyHandlers.delete(reqId);
          handler.reject(new Error(errText));
          return;
        }

        if (
          data.msg_type === 'authorize' ||
          data.error.code === 'InvalidToken' ||
          data.error.code === 'InvalidAppID' ||
          data.error.code === 'AuthorizationRequired'
        ) {
          this.clearConnectTimeout();
          this.stopPing();
          this.cleanupSocket(socket);
          this.emitError(errText);
          this.setStatus('error');
        } else if (data.msg_type === 'history' || data.msg_type === 'ticks_history' || data.echo_req?.ticks_history) {
          // Recover automatically from AlreadySubscribed or ticks_history error
          if (data.error.code === 'AlreadySubscribed' && this.activeSubscribedSymbol) {
            const sym = this.activeSubscribedSymbol;
            this.currentTickSubId = null;
            this.send({ forget_all: 'ticks' });
            setTimeout(() => {
              if (this.ws === socket && this.ws.readyState === WebSocket.OPEN && this.activeSubscribedSymbol === sym) {
                this.send({ ticks: sym, subscribe: 1 });
              }
            }, 250);
          } else if (this.activeSubscribedSymbol) {
            const sym = this.activeSubscribedSymbol;
            this.send({ ticks: sym, subscribe: 1 });
          }
        } else if (data.error.code === 'RateLimit') {
          // Ignore transient tick stream rate limits so bot continues executing without throwing banner
          return;
        } else if (data.msg_type === 'forget' || data.msg_type === 'forget_all') {
          // Non-fatal cleanup error, ignore
        } else {
          this.emitError(errText);
        }
        return;
      }

      if (reqId !== null && this.pendingProposalHandlers.has(reqId) && data.proposal?.id) {
        const handler = this.pendingProposalHandlers.get(reqId)!;
        clearTimeout(handler.timer);
        this.pendingProposalHandlers.delete(reqId);
        handler.resolve(String(data.proposal.id));
      }

      if (reqId !== null && this.pendingBuyHandlers.has(reqId) && data.buy) {
        const handler = this.pendingBuyHandlers.get(reqId)!;
        clearTimeout(handler.timer);
        this.pendingBuyHandlers.delete(reqId);
        handler.resolve({
          contractId: data.buy.contract_id,
          isSold: false,
          isExpired: false,
          status: 'open',
          profit: 0,
          payout: data.buy.payout || 0,
          buyPrice: data.buy.buy_price || handler.amount,
          longcode: data.buy.longcode,
        });
      }

      if (data.msg_type === 'authorize' && data.authorize) {
        this.clearConnectTimeout();
        this.emitError(null);
        const auth = data.authorize;
        this.account = {
          loginid: auth.loginid,
          balance: Number(auth.balance || 0),
          currency: auth.currency || 'USD',
          email: auth.email || '',
          isVirtual: Boolean(auth.is_virtual),
        };
        this.setStatus('authorized');
        this.onAccountCallbacks.forEach((cb) => cb(this.account));
        this.send({ balance: 1, subscribe: 1 });
      }

      if (data.msg_type === 'balance' && data.balance) {
        if (this.account) {
          this.account = {
            ...this.account,
            balance: Number(data.balance.balance ?? this.account.balance),
            currency: data.balance.currency || this.account.currency,
          };
          this.onAccountCallbacks.forEach((cb) => cb(this.account));
        }
      }

      if (data.msg_type === 'history' && data.history && Array.isArray(data.history.prices)) {
        const symbol = data.echo_req?.ticks_history || '';
        if (data.subscription?.id) {
          this.currentTickSubId = String(data.subscription.id);
        }
        const historyData: DerivTickHistory = {
          symbol: String(symbol),
          prices: data.history.prices.map((p: unknown) => Number(p)),
          times: Array.isArray(data.history.times) ? data.history.times.map((t: unknown) => Number(t)) : [],
          pipSize: typeof data.pip_size === 'number' ? data.pip_size : undefined,
        };
        this.onHistoryCallbacks.forEach((cb) => cb(historyData));
      }

      if (data.msg_type === 'tick' && data.tick) {
        if (data.subscription?.id) {
          this.currentTickSubId = String(data.subscription.id);
        }
        const tickData: DerivTick = {
          symbol: data.tick.symbol,
          quote: Number(data.tick.quote),
          epoch: Number(data.tick.epoch),
          pipSize: typeof data.tick.pip_size === 'number' ? data.tick.pip_size : typeof data.pip_size === 'number' ? data.pip_size : undefined,
        };
        this.onTickCallbacks.forEach((cb) => cb(tickData));
      }

      if (data.msg_type === 'proposal_open_contract' && data.proposal_open_contract) {
        const poc = data.proposal_open_contract;
        const openContract: DerivOpenContract = {
          contractId: poc.contract_id,
          isSold: Boolean(poc.is_sold),
          isExpired: Boolean(poc.is_expired),
          status: poc.status === 'won' ? 'won' : poc.status === 'lost' ? 'lost' : 'open',
          profit: Number(poc.profit || 0),
          payout: Number(poc.payout || 0),
          buyPrice: Number(poc.buy_price || 0),
          barrier: poc.barrier,
          exitTick: poc.exit_tick ? Number(poc.exit_tick) : undefined,
          longcode: poc.longcode,
        };
        this.onContractCallbacks.forEach((cb) => cb(openContract));
        if (openContract.isSold && data.subscription?.id) {
          this.send({ forget: data.subscription.id });
        }
      }
    } catch {
      // ignore
    }
  }
}

export const derivApi = new DerivApiService();
