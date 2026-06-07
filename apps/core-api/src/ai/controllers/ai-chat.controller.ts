import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Res,
  UseGuards,
} from '@nestjs/common';
import { Response } from 'express';
import { JwtAuthGuard } from 'src/auth/guards/jwt-auth.guard';
import { CurrentUser } from 'src/auth/decorators/current-user.decorator';
import { UserEntity } from 'src/user/user.entity';
import { AiChatService } from '../services/ai-chat.service';
import { CreateSessionDto, SendChatMessageDto } from '../dtos/ai-chat.dto';

@UseGuards(JwtAuthGuard)
@Controller('ai/chat')
export class AiChatController {
  constructor(private readonly chatService: AiChatService) {}

  @Post('sessions')
  createSession(
    @CurrentUser() user: UserEntity,
    @Body() dto: CreateSessionDto,
  ) {
    return this.chatService.createSession({ user, ...dto });
  }

  @Get('sessions')
  listSessions(@CurrentUser() user: UserEntity) {
    return this.chatService.listSessions(user.id);
  }

  @Get('sessions/:id')
  getSession(
    @CurrentUser() user: UserEntity,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.chatService.getSession(id, user.id);
  }

  @Delete('sessions/:id')
  deleteSession(
    @CurrentUser() user: UserEntity,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.chatService.deleteSession(id, user.id);
  }

  @Post('sessions/:id/stream')
  async streamChat(
    @CurrentUser() user: UserEntity,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: SendChatMessageDto,
    @Res() res: Response,
  ) {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders();

    const stream = this.chatService.streamChat(id, user.id, dto.content);

    try {
      for await (const token of stream) {
        res.write(
          `data: ${JSON.stringify({ type: 'chunk', content: token })}\n\n`,
        );
      }
      res.write(`data: ${JSON.stringify({ type: 'done' })}\n\n`);
    } catch (err) {
      res.write(
        `data: ${JSON.stringify({ type: 'error', message: err.message })}\n\n`,
      );
    } finally {
      res.end();
    }
  }
}
