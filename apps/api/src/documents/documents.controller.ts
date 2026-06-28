import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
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
import { extractDocumentText, titleFromFilename, type UploadedFileLike } from './text-extraction';

const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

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

  @Post('upload')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_UPLOAD_BYTES } }))
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: { type: 'object', properties: { file: { type: 'string', format: 'binary' } } },
  })
  @ApiCreatedResponse({ type: DocumentDto })
  async upload(
    @CurrentUser() user: AuthUser,
    @UploadedFile() file: UploadedFileLike,
  ): Promise<DocumentDto> {
    if (!file) throw new BadRequestException('No file uploaded');

    const content = (await extractDocumentText(file)).trim();
    if (!content) {
      throw new BadRequestException('Could not extract any text from that file');
    }

    const document = await this.documents.create(user.id, {
      title: titleFromFilename(file.originalname),
      content,
      tags: ['upload'],
    });
    return toDocumentDto(document);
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
