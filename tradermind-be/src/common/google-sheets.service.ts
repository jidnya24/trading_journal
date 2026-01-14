import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { google } from 'googleapis';

@Injectable()
export class GoogleSheetsService {
    private sheets;
    private spreadsheetId: string;

    constructor(private configService: ConfigService) {
        const clientEmail = this.configService.get<string>('GOOGLE_SHEETS_CLIENT_EMAIL');
        let privateKey = this.configService.get<string>('GOOGLE_SHEETS_PRIVATE_KEY');
        this.spreadsheetId = this.configService.get<string>('GOOGLE_SHEETS_SPREADSHEET_ID')!;

        if (privateKey) {
            // Remove any surrounding quotes or backticks
            privateKey = privateKey.replace(/^['"`]+|['"`]+$/g, '');
            // Convert literal \n strings to actual newlines
            privateKey = privateKey.replace(/\\n/g, '\n');
            // Ensure it starts with the BEGIN tag
            if (!privateKey.includes('-----BEGIN PRIVATE KEY-----')) {
                console.error('ERROR: Private key segment missing "BEGIN PRIVATE KEY" tag');
            }
        } else {
            console.error('ERROR: GOOGLE_SHEETS_PRIVATE_KEY is missing from configuration');
        }

        const auth = new google.auth.JWT({
            email: clientEmail,
            key: privateKey,
            scopes: ['https://www.googleapis.com/auth/spreadsheets'],
        });

        this.sheets = google.sheets({ version: 'v4', auth });
    }

    async appendRow(sheetName: string, values: any[]) {
        await this.sheets.spreadsheets.values.append({
            spreadsheetId: this.spreadsheetId,
            range: `${sheetName}!A1`,
            valueInputOption: 'RAW',
            requestBody: {
                values: [values],
            },
        });
    }

    async getRows(sheetName: string) {
        const response = await this.sheets.spreadsheets.values.get({
            spreadsheetId: this.spreadsheetId,
            range: `${sheetName}!A:Z`,
        });
        return response.data.values;
    }

    async updateRow(sheetName: string, range: string, values: any[]) {
        await this.sheets.spreadsheets.values.update({
            spreadsheetId: this.spreadsheetId,
            range: `${sheetName}!${range}`,
            valueInputOption: 'RAW',
            requestBody: {
                values: [values],
            },
        });
    }

    async clearRow(sheetName: string, range: string) {
        await this.sheets.spreadsheets.values.clear({
            spreadsheetId: this.spreadsheetId,
            range: `${sheetName}!${range}`,
        });
    }
}
