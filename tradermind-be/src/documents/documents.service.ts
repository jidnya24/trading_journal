import { Injectable, NotFoundException } from '@nestjs/common';
import { GoogleSheetsService } from '../common/google-sheets.service';
import * as fs from 'fs';
import { v4 as uuidv4 } from 'uuid';

@Injectable()
export class DocumentsService {
    private readonly SHEET_NAME = 'Documents';

    constructor(private googleSheetsService: GoogleSheetsService) { }

    private async getHeaderMap() {
        const rows = await this.googleSheetsService.getRows(this.SHEET_NAME);
        if (!rows || rows.length === 0) return null;
        return rows[0];
    }

    private mapDocToRow(doc: any, headers: string[]) {
        return headers.map(header => doc[header] !== undefined ? doc[header] : '');
    }

    private mapRowToDoc(row: any[], headers: string[]) {
        const doc: any = {};
        headers.forEach((header, index) => {
            let value = row[index];
            if (header === 'size') {
                value = value ? Number(value) : null;
            } else if (header === 'createdAt') {
                value = value ? new Date(value) : null;
            }
            doc[header] = value;
        });
        return doc;
    }

    async create(files: Express.Multer.File[]) {
        const headers = await this.getHeaderMap();
        if (!headers) {
            const initialHeaders = ['id', 'originalName', 'fileName', 'filePath', 'mimeType', 'size', 'createdAt'];
            await this.googleSheetsService.appendRow(this.SHEET_NAME, initialHeaders);
            return this.create(files);
        }

        const docs = files.map((file) => ({
            id: uuidv4(),
            originalName: file.originalname,
            fileName: file.filename,
            filePath: file.path,
            mimeType: file.mimetype,
            size: file.size,
            createdAt: new Date().toISOString(),
        }));

        for (const doc of docs) {
            const row = this.mapDocToRow(doc, headers);
            await this.googleSheetsService.appendRow(this.SHEET_NAME, row);
        }

        return docs;
    }

    async findAll() {
        const rows = await this.googleSheetsService.getRows(this.SHEET_NAME);
        if (!rows || rows.length <= 1) return [];

        const headers = rows[0];
        return rows.slice(1).map(row => this.mapRowToDoc(row, headers))
            .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    }

    async remove(id: string) {
        const rows = await this.googleSheetsService.getRows(this.SHEET_NAME);
        if (!rows || rows.length <= 1) throw new NotFoundException('Document not found');

        const headers = rows[0];
        const rowIndex = rows.findIndex(row => row[0] === id);
        if (rowIndex === -1) throw new NotFoundException('Document not found');

        const doc = this.mapRowToDoc(rows[rowIndex], headers);

        if (fs.existsSync(doc.filePath)) {
            fs.unlinkSync(doc.filePath);
        }

        await this.googleSheetsService.clearRow(this.SHEET_NAME, `A${rowIndex + 1}:G${rowIndex + 1}`);
        return { message: 'Document deleted successfully' };
    }
}
