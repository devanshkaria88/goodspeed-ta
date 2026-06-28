import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiTags,
} from '@nestjs/swagger';
import type { AuthUser } from '../auth/auth-user.interface';
import { CurrentUser } from '../auth/current-user.decorator';
import { DocumentsService } from './documents.service';
import { CreateDocumentDto } from './dto/create-document.dto';
import { DocumentDto, toDocumentDto } from './dto/document.dto';
import { UpdateDocumentDto } from './dto/update-document.dto';

@ApiTags('documents')
@ApiBearerAuth('supabase')
@Controller('documents')
export class DocumentsController {
  constructor(private readonly documents: DocumentsService) {}

  @Post()
  @ApiCreatedResponse({ type: DocumentDto })
  async create(
    @CurrentUser() user: AuthUser,
    @Body() dto: CreateDocumentDto,
  ): Promise<DocumentDto> {
    return toDocumentDto(await this.documents.create(user.id, dto));
  }

  @Get()
  @ApiOkResponse({ type: [DocumentDto] })
  async findAll(): Promise<DocumentDto[]> {
    return (await this.documents.findAll()).map(toDocumentDto);
  }

  @Get(':id')
  @ApiOkResponse({ type: DocumentDto })
  async findOne(@Param('id', ParseUUIDPipe) id: string): Promise<DocumentDto> {
    return toDocumentDto(await this.documents.findOne(id));
  }

  @Patch(':id')
  @ApiOkResponse({ type: DocumentDto })
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateDocumentDto,
  ): Promise<DocumentDto> {
    return toDocumentDto(await this.documents.update(id, dto));
  }

  @Delete(':id')
  @HttpCode(204)
  @ApiNoContentResponse()
  async remove(@Param('id', ParseUUIDPipe) id: string): Promise<void> {
    await this.documents.remove(id);
  }
}
