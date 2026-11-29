/**
 * Runtime mirrors of the pinned A2UI 1.0 schemas (fixtures/a2ui/PIN.md): the official catalog definition, which is the
 * 1.0 catalog-shape gate, and the final common_types, which a 1.0 catalog references for every standard type. They are
 * constants because validation must also run in a browser bundle; src/schema-mirrors.test.ts keeps each identical to
 * its vendored file. Do not edit by hand: re-vendor the fixture and regenerate this module.
 */
import type { Json } from "../../types.js";

export const catalogDefinitionV1_0: Json = {
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://a2ui.org/specification/v1_0/catalog_definition.json",
  "title": "A2UI Catalog Definition Schema",
  "description": "A collection of component and function definitions.",
  "type": "object",
  "properties": {
    "$schema": {
      "type": "string"
    },
    "$id": {
      "type": "string"
    },
    "protocolVersion": {
      "type": "string",
      "pattern": "^(0|[1-9][0-9]*)\\.(0|[1-9][0-9]*)(?:\\.(0|[1-9][0-9]*))?(?:-((?:0|[1-9][0-9]*|[0-9]*[a-zA-Z-][0-9a-zA-Z-]*)(?:\\.(?:0|[1-9][0-9]*|[0-9]*[a-zA-Z-][0-9a-zA-Z-]*))*))?(?:\\+([0-9a-zA-Z-]+(?:\\.[0-9a-zA-Z-]+)*))?$",
      "default": "0.9",
      "description": "The A2UI specification version of this catalog definition (e.g. '1.0'). Defaults to '0.9' if omitted."
    },
    "$defs": {
      "type": "object",
      "description": "Standardized schema definitions referenced from outside the catalog file, and custom leaf definitions.",
      "properties": {
        "anyComponent": {
          "title": "A2UI Any Component Schema",
          "description": "Unified validation schema for all components.",
          "$ref": "https://json-schema.org/draft/2020-12/schema"
        },
        "anyFunction": {
          "title": "A2UI Any Function Schema",
          "description": "Unified validation schema for all functions.",
          "$ref": "https://json-schema.org/draft/2020-12/schema"
        }
      },
      "required": [
        "anyComponent",
        "anyFunction"
      ],
      "additionalProperties": {
        "$ref": "#/$defs/LeafDefinition"
      }
    },
    "title": {
      "type": "string",
      "description": "The title of the catalog."
    },
    "description": {
      "type": "string",
      "description": "A human-readable description of the catalog."
    },
    "catalogId": {
      "type": "string",
      "description": "Unique identifier for this catalog."
    },
    "metadata": {
      "type": "object",
      "description": "Optional catalog-level metadata.",
      "properties": {
        "extensions": {
          "$ref": "common_types.json#/$defs/Extensions"
        }
      },
      "additionalProperties": false
    },
    "instructions": {
      "type": "string",
      "description": "Markdown-formatted design guidelines or instructions specific to this catalog."
    },
    "components": {
      "type": "object",
      "description": "Definitions for UI components supported by this catalog.",
      "propertyNames": {
        "not": {
          "const": "Surface"
        }
      },
      "additionalProperties": {
        "$ref": "#/$defs/ComponentDefinition"
      }
    },
    "functions": {
      "type": "object",
      "description": "Definitions for functions supported by this catalog.",
      "additionalProperties": {
        "$ref": "#/$defs/FunctionDefinition"
      }
    }
  },
  "required": [
    "catalogId"
  ],
  "additionalProperties": false,
  "$defs": {
    "FunctionCallValidationSchema": {
      "type": "object",
      "description": "JSON Schema structure that validates a wire-level FunctionCall object.",
      "properties": {
        "type": {
          "const": "object"
        },
        "description": {
          "type": "string"
        },
        "properties": {
          "type": "object",
          "properties": {
            "@call": {
              "type": "object",
              "properties": {
                "const": {
                  "type": "string"
                }
              },
              "required": [
                "const"
              ]
            },
            "args": {
              "type": "object",
              "description": "A JSON Schema describing the expected arguments (args) for this function.",
              "$ref": "https://json-schema.org/draft/2020-12/schema"
            }
          },
          "required": [
            "@call"
          ],
          "additionalProperties": false
        },
        "required": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "contains": {
            "const": "@call"
          }
        }
      },
      "required": [
        "type",
        "properties",
        "required"
      ]
    },
    "FunctionDefinition": {
      "type": "object",
      "description": "Describes a function's validation schema and interface metadata.",
      "allOf": [
        {
          "$ref": "#/$defs/FunctionCallValidationSchema"
        },
        {
          "type": "object",
          "properties": {
            "returnType": {
              "type": "string",
              "enum": [
                "string",
                "number",
                "boolean",
                "array",
                "object",
                "validationResult",
                "any",
                "void"
              ],
              "description": "The type of value this function returns."
            },
            "allowedCallers": {
              "type": "string",
              "enum": [
                "rendererOnly",
                "agentOnly",
                "rendererOrAgent"
              ],
              "default": "rendererOnly",
              "description": "Specifies which roles are authorized to invoke this function."
            },
            "requiresUserActivation": {
              "type": "boolean",
              "default": false,
              "description": "Specifies whether this function requires a user activation context to execute."
            }
          },
          "required": [
            "returnType"
          ]
        },
        {
          "if": {
            "properties": {
              "requiresUserActivation": {
                "const": true
              }
            },
            "required": [
              "requiresUserActivation"
            ]
          },
          "then": {
            "properties": {
              "allowedCallers": {
                "enum": [
                  "rendererOnly"
                ]
              }
            }
          }
        }
      ],
      "unevaluatedProperties": false
    },
    "LeafDefinition": {
      "type": "object",
      "description": "Describes a reusable leaf data type (e.g. design token, value union, or payload structure). Must not define a component schema.",
      "allOf": [
        {
          "$ref": "https://json-schema.org/draft/2020-12/schema"
        },
        {
          "not": {
            "anyOf": [
              {
                "properties": {
                  "properties": {
                    "type": "object",
                    "properties": {
                      "component": {
                        "type": "object",
                        "required": [
                          "const"
                        ]
                      }
                    },
                    "required": [
                      "component"
                    ]
                  }
                },
                "required": [
                  "properties"
                ]
              },
              {
                "properties": {
                  "allOf": {
                    "type": "array",
                    "contains": {
                      "properties": {
                        "properties": {
                          "type": "object",
                          "properties": {
                            "component": {
                              "type": "object",
                              "required": [
                                "const"
                              ]
                            }
                          },
                          "required": [
                            "component"
                          ]
                        }
                      },
                      "required": [
                        "properties"
                      ]
                    }
                  }
                },
                "required": [
                  "allOf"
                ]
              }
            ]
          }
        }
      ]
    },
    "ComponentDefinition": {
      "type": "object",
      "description": "Describes a component's validation schema and composition constraints.",
      "allOf": [
        {
          "$ref": "https://json-schema.org/draft/2020-12/schema"
        },
        {
          "type": "object",
          "properties": {
            "allowedParents": {
              "type": "array",
              "items": {
                "type": "string"
              },
              "description": "The list of parent component type names that can contain this component type. If omitted, all parent component types are allowed. To restrict a component so it can appear only as the top-level component (id='root') of a surface, set \"allowedParents\": [\"Surface\"]. To allow a component as either the top-level component of a surface or a child of a specific container, specify both (e.g., \"allowedParents\": [\"Surface\", \"CanvasContainer\"]).",
              "uniqueItems": true
            },
            "allowedChildren": {
              "type": "array",
              "items": {
                "type": "string"
              },
              "description": "The list of child component type names allowed inside this container or slot. If omitted, all child component types are allowed.",
              "uniqueItems": true
            },
            "metadata": {
              "type": "object",
              "description": "Optional static metadata.",
              "properties": {
                "extensions": {
                  "$ref": "common_types.json#/$defs/Extensions"
                }
              },
              "additionalProperties": false
            }
          },
          "not": {
            "anyOf": [
              {
                "required": [
                  "anyOf"
                ]
              },
              {
                "required": [
                  "oneOf"
                ]
              }
            ]
          }
        }
      ]
    },
    "ValidationResult": {
      "type": "object",
      "description": "Dynamic validation result object returned by a validation condition function or data binding.",
      "properties": {
        "valid": {
          "type": "boolean",
          "description": "Whether the check passed."
        },
        "code": {
          "type": "string",
          "description": "Machine-readable error code (e.g. EXPIRED_CARD, OUT_OF_RANGE)."
        },
        "message": {
          "type": "string",
          "description": "Human-readable error or warning message."
        },
        "severity": {
          "type": "string",
          "enum": [
            "error",
            "warning",
            "info"
          ],
          "default": "error",
          "description": "Severity level of the validation result."
        }
      },
      "required": [
        "valid"
      ]
    }
  }
};

export const commonTypesV1_0: Json = {
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://a2ui.org/specification/v1_0/common_types.json",
  "title": "A2UI Common Types",
  "description": "Common type definitions used across A2UI schemas.",
  "$defs": {
    "ComponentId": {
      "type": "string",
      "description": "The unique identifier for a component, used for both definitions and references within the same surface."
    },
    "CallId": {
      "type": "string",
      "description": "The unique identifier for a function call."
    },
    "AccessibilityAttributes": {
      "type": "object",
      "description": "Attributes to enhance accessibility when using assistive technologies like screen readers or model understanding.",
      "properties": {
        "label": {
          "$ref": "#/$defs/DynamicString",
          "description": "A short string, typically 1 to 3 words, used by assistive technologies to convey the purpose or intent of an element. For example, an input field might have an accessible label of 'User ID' or a button might be labeled 'Submit'."
        },
        "description": {
          "$ref": "#/$defs/DynamicString",
          "description": "Additional information provided by assistive technologies about an element such as instructions, format requirements, or result of an action. For example, a mute button might have a label of 'Mute' and a description of 'Silences notifications about this conversation'."
        },
        "live": {
          "type": "string",
          "description": "Controls screen reader announcements for dynamic updates (WAI-ARIA aria-live). 'polite' waits for user pause; 'assertive' interrupts immediately for alerts.",
          "enum": [
            "off",
            "polite",
            "assertive"
          ],
          "default": "off"
        },
        "hidden": {
          "$ref": "#/$defs/DynamicBoolean",
          "description": "Hides the element and its children from assistive technologies when true. Default is false."
        }
      },
      "additionalProperties": false
    },
    "Extensions": {
      "type": "object",
      "description": "Optional extension metadata. Keys MUST be Unicode identifiers (UAX #31). Keys starting with 'a2ui_' are reserved for official extensions.",
      "patternProperties": {
        "^[\\p{XID_Start}_][\\p{XID_Continue}]*$": {}
      },
      "additionalProperties": false
    },
    "ComponentCommon": {
      "type": "object",
      "properties": {
        "id": {
          "$ref": "#/$defs/ComponentId"
        },
        "@catalogId": {
          "type": "string",
          "description": "The catalog ID for this component, overriding any surface-level default catalogId."
        },
        "@accessibility": {
          "$ref": "#/$defs/AccessibilityAttributes"
        },
        "@metadata": {
          "type": "object",
          "description": "Optional component-level metadata for vendor extensions.",
          "properties": {
            "extensions": {
              "$ref": "#/$defs/Extensions"
            }
          },
          "additionalProperties": false
        }
      },
      "required": [
        "id"
      ]
    },
    "Child": {
      "$ref": "#/$defs/ComponentId",
      "description": "A reference to a single child component ID."
    },
    "ChildList": {
      "oneOf": [
        {
          "type": "array",
          "description": "A static list of child component IDs.",
          "items": {
            "$ref": "#/$defs/ComponentId"
          }
        },
        {
          "type": "object",
          "description": "A template for generating a dynamic list of children from a data model list. The `componentId` is the component to use as a template.",
          "properties": {
            "componentId": {
              "$ref": "#/$defs/ComponentId"
            },
            "path": {
              "type": "string",
              "description": "The path to the list of component property objects in the data model."
            }
          },
          "required": [
            "componentId",
            "path"
          ],
          "additionalProperties": false
        }
      ]
    },
    "DataBinding": {
      "type": "object",
      "properties": {
        "@path": {
          "type": "string",
          "description": "A JSON Pointer path to a value in the data model."
        }
      },
      "required": [
        "@path"
      ],
      "additionalProperties": false
    },
    "DynamicValue": {
      "description": "A value that can be a literal, a path, or a function call returning any type.",
      "oneOf": [
        {
          "type": "string"
        },
        {
          "type": "number"
        },
        {
          "type": "boolean"
        },
        {
          "type": "array"
        },
        {
          "type": "object",
          "propertyNames": {
            "not": {
              "pattern": "^@([^@]|$)"
            }
          },
          "not": {
            "anyOf": [
              {
                "required": [
                  "@path"
                ]
              },
              {
                "required": [
                  "@call"
                ]
              }
            ]
          }
        },
        {
          "$ref": "#/$defs/DataBinding"
        },
        {
          "$ref": "#/$defs/FunctionCall"
        }
      ]
    },
    "DynamicString": {
      "description": "Represents a string",
      "oneOf": [
        {
          "type": "string"
        },
        {
          "$ref": "#/$defs/DataBinding"
        },
        {
          "$ref": "#/$defs/FunctionCall"
        }
      ]
    },
    "DynamicNumber": {
      "description": "Represents a value that can be either a literal number, a path to a number in the data model, or a function call returning a number.",
      "oneOf": [
        {
          "type": "number"
        },
        {
          "$ref": "#/$defs/DataBinding"
        },
        {
          "$ref": "#/$defs/FunctionCall"
        }
      ]
    },
    "DynamicBoolean": {
      "description": "A boolean value that can be a literal, a path, or a function call returning a boolean or a validation result object (coerced to its 'valid' boolean).",
      "oneOf": [
        {
          "type": "boolean"
        },
        {
          "$ref": "#/$defs/DataBinding"
        },
        {
          "$ref": "#/$defs/FunctionCall"
        }
      ]
    },
    "DynamicStringList": {
      "description": "Represents a value that can be either a literal array of strings, a path to a string array in the data model, or a function call returning a string array.",
      "oneOf": [
        {
          "type": "array",
          "items": {
            "type": "string"
          }
        },
        {
          "$ref": "#/$defs/DataBinding"
        },
        {
          "$ref": "#/$defs/FunctionCall"
        }
      ]
    },
    "FunctionCommon": {
      "type": "object",
      "description": "Baseline envelope properties common to all function calls. Function-specific argument schemas ('args') are defined individually by each function in the active catalog.",
      "properties": {
        "@call": {
          "type": "string",
          "description": "The name of the function to call."
        },
        "catalogId": {
          "type": "string",
          "description": "The catalog ID for this function, overriding any surface-level default catalogId."
        }
      },
      "required": [
        "@call"
      ]
    },
    "IndexSystemFunction": {
      "type": "object",
      "description": "Returns the 0-based index of the current item when rendering a dynamic list from a template. This function MUST ONLY be available when evaluating template items within a list context.",
      "properties": {
        "@call": {
          "const": "@index"
        },
        "args": {
          "type": "object",
          "properties": {
            "offset": {
              "$ref": "#/$defs/DynamicNumber",
              "description": "Optional. An offset to add to the 0-based index (e.g., 1 for 1-based indexing). Defaults to 0.",
              "default": 0
            }
          },
          "unevaluatedProperties": false
        }
      },
      "required": [
        "@call"
      ],
      "unevaluatedProperties": false,
      "returnType": "number"
    },
    "FunctionCall": {
      "type": "object",
      "description": "Invokes a named function, combining common function properties with the catalog function definition.",
      "allOf": [
        {
          "$ref": "#/$defs/FunctionCommon"
        },
        {
          "oneOf": [
            {
              "$ref": "catalog.json#/$defs/anyFunction"
            },
            {
              "$ref": "#/$defs/IndexSystemFunction"
            }
          ]
        }
      ],
      "unevaluatedProperties": false
    },
    "CheckRule": {
      "type": "object",
      "description": "A single validation check rule applied to an input component. The condition function or path evaluates to a structured validation result object or a boolean (which is coerced to a validation result object).",
      "properties": {
        "condition": {
          "description": "Path or function call evaluating to a structured validation result object or a boolean.",
          "oneOf": [
            {
              "$ref": "#/$defs/DataBinding"
            },
            {
              "$ref": "#/$defs/FunctionCall"
            }
          ]
        },
        "message": {
          "type": "string",
          "description": "Optional fallback error message."
        }
      },
      "required": [
        "condition"
      ],
      "additionalProperties": false
    },
    "Checkable": {
      "type": "object",
      "description": "Properties for components that support renderer-side checks.",
      "properties": {
        "@checks": {
          "type": "array",
          "description": "A list of validation check rules to perform on the component.",
          "items": {
            "$ref": "#/$defs/CheckRule"
          }
        }
      }
    },
    "Action": {
      "description": "Defines an interaction handler that can either trigger an agent-side event or execute a local renderer-side function.",
      "oneOf": [
        {
          "type": "object",
          "description": "Triggers an agent-side event.",
          "properties": {
            "event": {
              "type": "object",
              "description": "The event to dispatch to the agent.",
              "properties": {
                "name": {
                  "type": "string",
                  "description": "The name of the action to be dispatched to the agent."
                },
                "userMessage": {
                  "$ref": "#/$defs/DynamicString",
                  "description": "An optional human-readable message describing the action performed by the user, resolved by the renderer and included in the outbound action message."
                },
                "context": {
                  "type": "object",
                  "description": "A JSON object containing the key-value pairs for the action context. Values can be literals or paths. Use literal values unless the value must be dynamically bound to the data model. Do NOT use paths for static IDs.",
                  "additionalProperties": {
                    "$ref": "#/$defs/DynamicValue"
                  }
                }
              },
              "required": [
                "name"
              ],
              "additionalProperties": false
            }
          },
          "required": [
            "event"
          ],
          "additionalProperties": false
        },
        {
          "type": "object",
          "description": "Executes a renderer or agent-side function.",
          "properties": {
            "functionCall": {
              "$ref": "#/$defs/FunctionCall"
            }
          },
          "required": [
            "functionCall"
          ],
          "additionalProperties": false
        }
      ]
    },
    "Surface": {
      "title": "Surface Container Component",
      "description": "The reserved canonical container component representing an A2UI surface. The Surface component is immutable and always has 'child': 'root'.",
      "type": "object",
      "allowedParents": [],
      "properties": {
        "component": {
          "const": "Surface"
        },
        "child": {
          "const": "root"
        }
      },
      "additionalProperties": false
    },
    "FunctionResponse": {
      "type": "object",
      "description": "The return response matching a callAgentFunction or callRendererFunction invocation.",
      "properties": {
        "functionCallId": {
          "$ref": "#/$defs/CallId",
          "description": "The unique ID matching the initiating function call."
        },
        "value": {
          "description": "The return value of the function."
        },
        "error": {
          "type": "object",
          "description": "An error object indicating failure of the function execution.",
          "properties": {
            "code": {
              "type": "string"
            },
            "message": {
              "type": "string"
            }
          },
          "required": [
            "code",
            "message"
          ],
          "additionalProperties": false
        }
      },
      "required": [
        "functionCallId"
      ],
      "oneOf": [
        {
          "required": [
            "value"
          ]
        },
        {
          "required": [
            "error"
          ]
        }
      ],
      "additionalProperties": false
    }
  }
};
