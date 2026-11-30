export interface TgUser {
  id: number;
  username?: string;
  first_name?: string;
  language_code?: string;
}

export interface TgPhotoSize {
  file_id: string;
  file_unique_id: string;
  width: number;
  height: number;
}

export interface TgFile {
  file_id: string;
  file_unique_id: string;
  file_name?: string;
  mime_type?: string;
}

export interface TgMessage {
  message_id: number;
  chat: { id: number; type: string };
  from?: TgUser;
  text?: string;
  photo?: TgPhotoSize[];
  video?: TgFile;
  document?: TgFile;
  media_group_id?: string;
}

export interface TgCallbackQuery {
  id: string;
  from: TgUser;
  message?: TgMessage;
  data?: string;
}

export interface TgUpdate {
  update_id: number;
  message?: TgMessage;
  callback_query?: TgCallbackQuery;
}

export interface Button {
  text: string;
  callback_data?: string;
  url?: string;
}

export type Keyboard = Button[][];

export class TelegramError extends Error {
  constructor(
    message: string,
    readonly code?: number,
  ) {
    super(message);
  }
}

export class Telegram {
  constructor(private readonly token: string) {}

  async call<T = unknown>(method: string, body?: Record<string, unknown>): Promise<T> {
    const response = await fetch(`https://api.telegram.org/bot${this.token}/${method}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
    });
    const json = (await response.json().catch(() => ({ ok: false, description: `HTTP ${response.status}` }))) as {
      ok: boolean;
      description?: string;
      error_code?: number;
      result: T;
    };
    if (!json.ok) {
      throw new TelegramError(json.description || `Telegram ${method} failed`, json.error_code);
    }
    return json.result;
  }

  send(chatId: number, text: string, keyboard?: Keyboard): Promise<unknown> {
    return this.call('sendMessage', {
      chat_id: chatId,
      text,
      disable_web_page_preview: true,
      reply_markup: keyboard ? { inline_keyboard: keyboard } : undefined,
    });
  }

  async answer(callbackId: string, text?: string): Promise<void> {
    try {
      await this.call('answerCallbackQuery', { callback_query_id: callbackId, text });
    } catch {
      // An expired callback (older than ~15 s) is harmless.
    }
  }

  /** Download a file the user sent; bytes go straight to Supabase Storage. */
  async download(fileId: string): Promise<{ bytes: ArrayBuffer; contentType: string; path: string }> {
    const file = await this.call<{ file_path?: string }>('getFile', { file_id: fileId });
    if (!file.file_path) throw new Error('Telegram getFile: no file_path');
    const res = await fetch(`https://api.telegram.org/file/bot${this.token}/${file.file_path}`);
    if (!res.ok) throw new Error(`Telegram download HTTP ${res.status}`);
    return {
      bytes: await res.arrayBuffer(),
      contentType: (res.headers.get('content-type') || '').split(';')[0].trim().toLowerCase(),
      path: file.file_path.toLowerCase(),
    };
  }
}
