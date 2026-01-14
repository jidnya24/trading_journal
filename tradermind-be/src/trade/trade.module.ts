import { Module } from '@nestjs/common';
import { TradeService } from './trade.service';
import { TradeController } from './trade.controller';
import { GoogleSheetsService } from '../common/google-sheets.service';

@Module({
    controllers: [TradeController],
    providers: [TradeService, GoogleSheetsService],
    exports: [TradeService],
})
export class TradeModule { }