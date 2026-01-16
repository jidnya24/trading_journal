import { Injectable, InternalServerErrorException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { google } from 'googleapis';

@Injectable()
export class GoogleSheetsService {
    private sheets;
    private spreadsheetId: string;
    private isInitialized = false;
    private initializationError: string | null = null;

    constructor(private configService: ConfigService) {
        try {
            const clientEmail = this.configService.get<string>('GOOGLE_SHEETS_CLIENT_EMAIL');
            let privateKey = this.configService.get<string>('GOOGLE_SHEETS_PRIVATE_KEY');
            this.spreadsheetId = this.configService.get<string>('GOOGLE_SHEETS_SPREADSHEET_ID') || '';

            // Validate all required config
            if (!clientEmail) {
                this.initializationError = 'Missing GOOGLE_SHEETS_CLIENT_EMAIL in configuration';
                console.error('ERROR:', this.initializationError);
                return;
            }

            if (!privateKey) {
                this.initializationError = 'Missing GOOGLE_SHEETS_PRIVATE_KEY in configuration';
                console.error('ERROR:', this.initializationError);
                return;
            }

            if (!this.spreadsheetId) {
                this.initializationError = 'Missing GOOGLE_SHEETS_SPREADSHEET_ID in configuration';
                console.error('ERROR:', this.initializationError);
                return;
            }

            console.log('[GoogleSheets] Starting initialization...');
            console.log('[GoogleSheets] Client Email:', clientEmail);
            console.log('[GoogleSheets] Spreadsheet ID:', this.spreadsheetId);
            console.log('[GoogleSheets] Private Key length before processing:', privateKey.length);

            // Remove any surrounding quotes or backticks
            privateKey = privateKey.replace(/^['"`]+|['"`]+$/g, '');
            console.log('[GoogleSheets] Private Key length after removing quotes:', privateKey.length);

            // Convert literal \n strings to actual newlines
            privateKey = privateKey.replace(/\\n/g, '\n');
            console.log('[GoogleSheets] Private Key length after converting \\n:', privateKey.length);

            // Validate private key format
            const hasBegin = privateKey.includes('-----BEGIN PRIVATE KEY-----');
            const hasEnd = privateKey.includes('-----END PRIVATE KEY-----');
            
            console.log('[GoogleSheets] Private key has BEGIN marker:', hasBegin);
            console.log('[GoogleSheets] Private key has END marker:', hasEnd);
            console.log('[GoogleSheets] First 100 chars:', privateKey.substring(0, 100));
            console.log('[GoogleSheets] Last 100 chars:', privateKey.substring(privateKey.length - 100));

            if (!hasBegin || !hasEnd) {
                this.initializationError = 'Private key is incomplete or malformed. Must contain both -----BEGIN PRIVATE KEY----- and -----END PRIVATE KEY-----';
                console.error('ERROR:', this.initializationError);
                return;
            }

            console.log('[GoogleSheets] Creating JWT auth...');
            const auth = new google.auth.JWT({
                email: clientEmail,
                key: privateKey,
                scopes: ['https://www.googleapis.com/auth/spreadsheets'],
            });

            console.log('[GoogleSheets] Creating sheets API client...');
            this.sheets = google.sheets({ version: 'v4', auth });
            
            this.isInitialized = true;
            console.log('[GoogleSheets] ✅ Google Sheets Service initialized successfully');
        } catch (error) {
            this.initializationError = `Failed to initialize Google Sheets service: ${error.message}`;
            console.error('ERROR during initialization:', error);
            console.error('ERROR message:', this.initializationError);
        }
    }

    private validateInitialization() {
        if (!this.isInitialized || this.initializationError) {
            const errorMsg = this.initializationError || 'Google Sheets service is not properly initialized';
            console.error('[GoogleSheets] Validation failed:', errorMsg);
            throw new InternalServerErrorException(errorMsg);
        }
    }

    async appendRow(sheetName: string, values: any[]) {
        this.validateInitialization();
        try {
            // Safety check: ensure values is 1D array, then wrap in 2D format
            if (!Array.isArray(values)) {
                throw new Error('Values must be an array');
            }
            const row = Array.isArray(values[0]) ? values : [values];
            
            await this.sheets.spreadsheets.values.append({
                spreadsheetId: this.spreadsheetId,
                range: `${sheetName}!A1`,
                valueInputOption: 'RAW',
                requestBody: {
                    values: row,
                },
            });
            console.log(`[GoogleSheets] ✅ Successfully appended row to '${sheetName}'`);
        } catch (error) {
            console.error(`Error appending row to sheet '${sheetName}':`, error.message);
            throw new InternalServerErrorException(`Failed to append row: ${error.message}`);
        }
    }

// async getRows(sheetName: string) {
//   try {
//     const response = await this.sheets.spreadsheets.values.get({
//       spreadsheetId: this.spreadsheetId,
//       range: `'${sheetName}'!A:Z`,
//     });
//     return response.data.values || [];
//   } catch (error) {
//     console.error(`Error fetching rows from sheet '${sheetName}':`, error.message);
//     throw new InternalServerErrorException(
//       `Failed to fetch rows: ${error.message}`,
//     );
//   }
// }
async getRows(sheetName: string) {
  try {
    const response = await this.sheets.spreadsheets.values.get({
      spreadsheetId: this.spreadsheetId,
      range: `'${sheetName}'!A:Z`,
    });

    const rows = response.data.values || [];

    if (rows.length === 0) return [];

    const [headers, ...dataRows] = rows;

    return dataRows.map((row) => {
      const obj: Record<string, any> = {};
      headers.forEach((header, index) => {
        obj[header] = row[index] ?? null;
      });
      return obj;
    });
  } catch (error) {
    console.error(`Error fetching rows from sheet '${sheetName}':`, error.message);
    throw new InternalServerErrorException(
      `Failed to fetch rows: ${error.message}`,
    );
  }
}

async getHeaders(sheetName: string): Promise<string[]> {
  try {
    const response = await this.sheets.spreadsheets.values.get({
      spreadsheetId: this.spreadsheetId,
      range: `'${sheetName}'!1:1`,
    });

    const rows = response.data.values || [];
    return rows.length > 0 ? rows[0] : [];
  } catch (error) {
    console.error(`Error fetching headers from sheet '${sheetName}':`, error.message);
    throw new InternalServerErrorException(
      `Failed to fetch headers: ${error.message}`,
    );
  }
}



    async updateRow(sheetName: string, range: string, values: any[]) {
        this.validateInitialization();
        try {
            await this.sheets.spreadsheets.values.update({
                spreadsheetId: this.spreadsheetId,
                range: `${sheetName}!${range}`,
                valueInputOption: 'RAW',
                requestBody: {
                    values: [values],
                },
            });
        } catch (error) {
            console.error(`Error updating row in sheet '${sheetName}':`, error.message);
            throw new InternalServerErrorException(`Failed to update row: ${error.message}`);
        }
    }

    async clearRow(sheetName: string, range: string) {
        this.validateInitialization();
        try {
            await this.sheets.spreadsheets.values.clear({
                spreadsheetId: this.spreadsheetId,
                range: `${sheetName}!${range}`,
            });
        } catch (error) {
            console.error(`Error clearing row in sheet '${sheetName}':`, error.message);
            throw new InternalServerErrorException(`Failed to clear row: ${error.message}`);
        }
    }
}
