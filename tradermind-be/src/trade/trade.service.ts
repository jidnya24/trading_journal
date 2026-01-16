import { Injectable, NotFoundException } from '@nestjs/common';
import { CreateTradeDto } from './dto/create-trade.dto';
import { GoogleSheetsService } from '../common/google-sheets.service';
import { v4 as uuidv4 } from 'uuid';

@Injectable()
export class TradeService {
    private readonly SHEET_NAME = 'Trades';

    constructor(private googleSheetsService: GoogleSheetsService) { }

    private async getHeaderMap() {
        try {
            const headers = await this.googleSheetsService.getHeaders(this.SHEET_NAME);
            console.log('[Trade] getHeaderMap - headers:', headers);
            if (!headers || headers.length === 0) {
                console.log('[Trade] getHeaderMap - no headers found');
                return null;
            }
            return headers;
        } catch (error) {
            console.error('[Trade] getHeaderMap error:', error);
            throw error;
        }
    }

    private mapTradeToRow(trade: any, headers: string[]) {
        console.log('[Trade] mapTradeToRow - trade keys:', Object.keys(trade));
        console.log('[Trade] mapTradeToRow - headers:', headers);
        
        const row = headers.map((header, index) => {
            const value = trade[header];
            let result = '';
            
            if (Array.isArray(value)) {
                result = value.join(',');
            } else if (value !== undefined && value !== null) {
                result = String(value);
            }
            
            console.log(`[Trade] mapTradeToRow[${index}] ${header} = ${result}`);
            return result;
        });
        
        return row;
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
        const EXPECTED_HEADERS = [
            'tradeId', 'market', 'assetType', 'timeframe', 'strategyMethod',
            'plannedStopLoss', 'plannedTarget', 'actualExitPrice', 'riskRewardPlanned',
            'riskRewardAchieved', 'followedStopLoss', 'emotionalStateDuring',
            'emotionalStateAfter', 'confidenceLevel', 'mistakesMade', 'rulesFollowed',
            'profitOrLoss', 'images', 'createdAt', 'updatedAt'
        ];

        let headers = await this.getHeaderMap();
        
        // Check if headers exist and match expected headers
        if (!headers || headers.length === 0) {
            console.log('[Trade] Sheet empty, initializing with correct headers...');
            await this.googleSheetsService.appendRow(this.SHEET_NAME, EXPECTED_HEADERS);
            console.log('[Trade] Headers initialized');
            return this.create(createTradeDto, imagePaths);
        }

        // Check if headers don't match expected format (old schema like ['A', 'B', 'C'])
        const headersStr = JSON.stringify(headers);
        const expectedStr = JSON.stringify(EXPECTED_HEADERS);
        
        if (headersStr !== expectedStr) {
            console.log('[Trade] ⚠️  Sheet headers mismatch!');
            console.log('[Trade] Found headers:', headers);
            console.log('[Trade] Expected headers:', EXPECTED_HEADERS);
            
            // Clear the sheet and reinitialize with correct headers
            console.log('[Trade] Clearing sheet and reinitializing...');
            await this.googleSheetsService.clearRow(this.SHEET_NAME, 'A1:Z1000');
            await this.googleSheetsService.appendRow(this.SHEET_NAME, EXPECTED_HEADERS);
            console.log('[Trade] Sheet reinitialized with correct headers');
            return this.create(createTradeDto, imagePaths);
        }

        console.log('[Trade] Headers validated:', headers);

        // Generate trade ID and timestamps
        const tradeId = uuidv4();
        const createdAt = new Date().toISOString();
        const updatedAt = createdAt;

        // Create complete trade object with all fields
        const newTrade = {
            tradeId,
            market: createTradeDto.market || '',
            assetType: createTradeDto.assetType || '',
            timeframe: createTradeDto.timeframe || '',
            strategyMethod: createTradeDto.strategyMethod || '',
            plannedStopLoss: createTradeDto.plannedStopLoss || '',
            plannedTarget: createTradeDto.plannedTarget || '',
            actualExitPrice: createTradeDto.actualExitPrice || '',
            riskRewardPlanned: createTradeDto.riskRewardPlanned || '',
            riskRewardAchieved: createTradeDto.riskRewardAchieved || '',
            followedStopLoss: createTradeDto.followedStopLoss || '',
            emotionalStateDuring: createTradeDto.emotionalStateDuring || [],
            emotionalStateAfter: createTradeDto.emotionalStateAfter || '',
            confidenceLevel: createTradeDto.confidenceLevel || '',
            mistakesMade: createTradeDto.mistakesMade || [],
            rulesFollowed: createTradeDto.rulesFollowed || '',
            profitOrLoss: createTradeDto.profitOrLoss || '',
            images: imagePaths || [],
            createdAt,
            updatedAt,
        };

        console.log('[Trade] Creating trade:', tradeId);

        // Map trade to row using headers
        const row = this.mapTradeToRow(newTrade, headers);
        console.log('[Trade] Appending row to sheets...');
        await this.googleSheetsService.appendRow(this.SHEET_NAME, row);
        console.log('[Trade] ✅ Trade successfully stored in sheets');

        // Return response with all fields
        return newTrade;
    }

    async findAll(): Promise<any[]> {
        const rows = await this.googleSheetsService.getRows(this.SHEET_NAME);
        if (!rows || rows.length === 0) return [];

        // Since getRows already returns objects, we can return them directly
        const trades = rows.map(row => {
            // Convert object values to match the expected format
            return Object.keys(row).reduce((trade, key) => {
                let value = row[key];
                if (['emotionalStateDuring', 'mistakesMade', 'images'].includes(key)) {
                    value = value ? String(value).split(',').filter(v => v) : [];
                } else if (['confidenceLevel', 'rulesFollowed', 'plannedStopLoss', 'plannedTarget', 'actualExitPrice'].includes(key)) {
                    value = value ? Number(value) : null;
                } else if (key === 'followedStopLoss') {
                    value = value === 'true' || value === true;
                } else if (key === 'tradeDate' || key === 'createdAt' || key === 'updatedAt') {
                    value = value ? new Date(value) : null;
                }
                trade[key] = value;
                return trade;
            }, {});
        });
        
        return trades.sort((a, b) => {
            const dateA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
            const dateB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
            return dateB - dateA;
        });
    }

    async findOne(id: string): Promise<any> {
        const rows = await this.googleSheetsService.getRows(this.SHEET_NAME);
        if (!rows || rows.length === 0) throw new NotFoundException(`Trade with ID ${id} not found`);

        const rowIndex = rows.findIndex(row => row.tradeId === id);
        if (rowIndex === -1) throw new NotFoundException(`Trade with ID ${id} not found`);

        const tradeData = rows[rowIndex];
        const trade = Object.keys(tradeData).reduce((acc, key) => {
            let value = tradeData[key];
            if (['emotionalStateDuring', 'mistakesMade', 'images'].includes(key)) {
                value = value ? String(value).split(',').filter(v => v) : [];
            } else if (['confidenceLevel', 'rulesFollowed', 'plannedStopLoss', 'plannedTarget', 'actualExitPrice'].includes(key)) {
                value = value ? Number(value) : null;
            } else if (key === 'followedStopLoss') {
                value = value === 'true' || value === true;
            } else if (key === 'tradeDate' || key === 'createdAt' || key === 'updatedAt') {
                value = value ? new Date(value) : null;
            }
            acc[key] = value;
            return acc;
        }, {});

        return { trade, rowIndex: rowIndex + 1 };
    }

    async update(id: string, updateTradeDto: Partial<CreateTradeDto>, imagePaths?: string[]): Promise<any> {
        const { trade, rowIndex } = await this.findOne(id);
        
        // Get headers from the first row of raw data
        const rawRows = await this.googleSheetsService.getRows(this.SHEET_NAME);
        if (!rawRows || rawRows.length === 0) {
            throw new NotFoundException('No trades found');
        }
        
        const headers = Object.keys(rawRows[0]);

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
        try {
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
        } catch (error) {
            console.error('Error fetching trade statistics:', error);
            throw error;
        }
    }
}