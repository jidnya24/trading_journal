import { Injectable, NotFoundException } from '@nestjs/common';
import { CreateTradeDto } from './dto/create-trade.dto';
import { GoogleSheetsService } from '../common/google-sheets.service';
import { v4 as uuidv4 } from 'uuid';

@Injectable()
export class TradeService {
    private readonly SHEET_NAME = 'Trades';

    constructor(private googleSheetsService: GoogleSheetsService) { }

    private async getHeaderMap() {
        const rows = await this.googleSheetsService.getRows(this.SHEET_NAME);
        if (!rows || rows.length === 0) return null;
        return rows[0];
    }

    private mapTradeToRow(trade: any, headers: string[]) {
        return headers.map(header => {
            const value = trade[header];
            if (Array.isArray(value)) return value.join(',');
            return value !== undefined ? value : '';
        });
    }

    private mapRowToTrade(row: any[], headers: string[]) {
        const trade: any = {};
        headers.forEach((header, index) => {
            let value = row[index];
            if (['emotionalStateDuring', 'mistakesMade', 'images'].includes(header)) {
                value = value ? value.split(',') : [];
            } else if (['confidenceLevel', 'rulesFollowed', 'plannedStopLoss', 'plannedTarget', 'actualExitPrice'].includes(header)) {
                value = value ? Number(value) : null;
            } else if (header === 'followedStopLoss') {
                value = value === 'true';
            } else if (header === 'tradeDate' || header === 'createdAt' || header === 'updatedAt') {
                value = value ? new Date(value) : null;
            }
            trade[header] = value;
        });
        return trade;
    }

    async create(createTradeDto: CreateTradeDto, imagePaths?: string[]): Promise<any> {
        const headers = await this.getHeaderMap();
        if (!headers) {
            // Initialize sheet with headers if empty
            const initialHeaders = [
                'id', 'tradeDate', 'market', 'assetType', 'timeframe', 'strategyMethod',
                'plannedStopLoss', 'plannedTarget', 'actualExitPrice', 'riskRewardPlanned',
                'riskRewardAchieved', 'followedStopLoss', 'emotionalStateDuring',
                'emotionalStateAfter', 'confidenceLevel', 'mistakesMade', 'rulesFollowed',
                'profitOrLoss', 'images', 'createdAt', 'updatedAt'
            ];
            await this.googleSheetsService.appendRow(this.SHEET_NAME, initialHeaders);
            return this.create(createTradeDto, imagePaths);
        }

        const newTrade = {
            ...createTradeDto,
            id: uuidv4(),
            tradeDate: new Date().toISOString(),
            images: imagePaths || [],
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
        };

        const row = this.mapTradeToRow(newTrade, headers);
        await this.googleSheetsService.appendRow(this.SHEET_NAME, row);
        return newTrade;
    }

    async findAll(): Promise<any[]> {
        const rows = await this.googleSheetsService.getRows(this.SHEET_NAME);
        if (!rows || rows.length <= 1) return [];

        const headers = rows[0];
        const trades = rows.slice(1).map(row => this.mapRowToTrade(row, headers));
        return trades.sort((a, b) => new Date(b.tradeDate).getTime() - new Date(a.tradeDate).getTime());
    }

    async findOne(id: string): Promise<any> {
        const rows = await this.googleSheetsService.getRows(this.SHEET_NAME);
        if (!rows || rows.length <= 1) throw new NotFoundException(`Trade with ID ${id} not found`);

        const headers = rows[0];
        const rowIndex = rows.findIndex(row => row[0] === id);
        if (rowIndex === -1) throw new NotFoundException(`Trade with ID ${id} not found`);

        return { trade: this.mapRowToTrade(rows[rowIndex], headers), rowIndex: rowIndex + 1 };
    }

    async update(id: string, updateTradeDto: Partial<CreateTradeDto>, imagePaths?: string[]): Promise<any> {
        const { trade, rowIndex } = await this.findOne(id);
        const headers = await this.getHeaderMap();

        const updatedTrade = {
            ...trade,
            ...updateTradeDto,
            updatedAt: new Date().toISOString(),
        };

        if (imagePaths) {
            updatedTrade.images = imagePaths;
        }

        const row = this.mapTradeToRow(updatedTrade, headers);
        await this.googleSheetsService.updateRow(this.SHEET_NAME, `A${rowIndex}:Z${rowIndex}`, row);
        return updatedTrade;
    }

    async remove(id: string): Promise<void> {
        const { rowIndex } = await this.findOne(id);
        // Google Sheets API doesn't have a simple "delete row" in the basic values API, 
        // it usually clears it. For a proper delete we'd need batchUpdate.
        // For now, let's clear it or leave it as is if complex.
        // Actually, clearRow is implemented.
        await this.googleSheetsService.clearRow(this.SHEET_NAME, `A${rowIndex}:Z${rowIndex}`);
    }

    async getTradeStatistics() {
        const trades = await this.findAll();
        const totalTrades = trades.length;
        const profitTrades = trades.filter(t => t.profitOrLoss === 'Profit').length;
        const lossTrades = trades.filter(t => t.profitOrLoss === 'Loss').length;

        return {
            totalTrades,
            profitTrades,
            lossTrades,
            winRate: totalTrades > 0 ? ((profitTrades / totalTrades) * 100).toFixed(2) : 0,
        };
    }
}