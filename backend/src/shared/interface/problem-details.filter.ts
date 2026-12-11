import type { ArgumentsHost, ExceptionFilter } from '@nestjs/common';
import { HttpException } from '@nestjs/common';
import type { Response } from 'express';
import { DomainErrorException } from './domain-error.exception';
import { mapDomainError, type ProblemDetails, type ProblemDetailsFieldError } from './problem-details.mapper';

interface HttpErrorBody {
  statusCode?: number;
  error?: string;
  message?: string | string[];
}

const isHttpErrorBody = (value: unknown): value is HttpErrorBody =>
  typeof value === 'object' && value !== null;

const fieldErrorsFromMessages = (messages: string[]): ProblemDetailsFieldError[] =>
  messages.map((message) => ({ field: message.split(' ')[0] ?? 'payload', message }));

export class ProblemDetailsFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost): void {
    const response = host.switchToHttp().getResponse<Response>();
    const request = host.switchToHttp().getRequest<{ originalUrl?: string; url?: string }>();
    const instance = request.originalUrl ?? request.url ?? '/';

    if (exception instanceof DomainErrorException) {
      const problem = mapDomainError(exception.domainError, instance);
      response.status(problem.status).type('application/problem+json').json(problem);
      return;
    }

    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const body = exception.getResponse();
      const messages = isHttpErrorBody(body)
        ? Array.isArray(body.message)
          ? body.message
          : [body.message ?? exception.message]
        : [exception.message];
      const detail = messages[0] ?? exception.message;
      const problem: ProblemDetails = {
        type: `https://api.checkout.local/errors/http-${status}`,
        title: isHttpErrorBody(body) && body.error ? body.error : exception.name,
        status,
        detail,
        instance,
        code: status === 400 ? 'VALIDATION_FAILED' : `HTTP_${status}`,
        ...(messages.length > 1 ? { errors: fieldErrorsFromMessages(messages) } : {}),
      };
      response.status(status).type('application/problem+json').json(problem);
      return;
    }

    const problem: ProblemDetails = {
      type: 'https://api.checkout.local/errors/internal-server-error',
      title: 'Internal Server Error',
      status: 500,
      detail: 'An unexpected error occurred.',
      instance,
      code: 'INTERNAL_SERVER_ERROR',
    };
    response.status(500).type('application/problem+json').json(problem);
  }
}
