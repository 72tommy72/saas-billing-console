import { applyDecorators } from '@nestjs/common';
import { ApiBody, ApiQuery } from '@nestjs/swagger';
import type { SchemaObject } from '@nestjs/swagger/dist/interfaces/open-api-spec.interface';
import type { ObjectSchema } from 'joi';
import j2s from 'joi-to-swagger';

interface ConvertedObjectSchema extends SchemaObject {
  properties?: Record<string, SchemaObject>;
  required?: string[];
}

const toOpenApi = (schema: ObjectSchema) =>
  j2s(schema).swagger as ConvertedObjectSchema;

/**
 * Documents a request body from the same Joi schema that validates it,
 * so the OpenAPI spec cannot drift from the real validation rules.
 */
export function ApiJoiBody(schema: ObjectSchema) {
  return ApiBody({ schema: toOpenApi(schema) });
}

/** Documents each key of a Joi query schema as an OpenAPI query parameter. */
export function ApiJoiQuery(schema: ObjectSchema) {
  const converted = toOpenApi(schema);
  const properties = converted.properties ?? {};
  const required = converted.required ?? [];
  return applyDecorators(
    ...Object.entries(properties).map(([name, prop]) =>
      ApiQuery({ name, required: required.includes(name), schema: prop }),
    ),
  );
}
