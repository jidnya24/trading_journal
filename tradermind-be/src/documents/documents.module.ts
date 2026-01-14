import { Module } from '@nestjs/common';
import { DocumentsService } from './documents.service';
import { DocumentsController } from './documents.controller';
import { GoogleSheetsService } from '../common/google-sheets.service';

@Module({
    controllers: [DocumentsController],
    providers: [DocumentsService, GoogleSheetsService],
})
export class DocumentsModule { }
