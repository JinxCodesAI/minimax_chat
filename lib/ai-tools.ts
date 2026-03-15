export const CLARIFICATION_TOOL = {
    name: "provide_clarification",
    description: "Provide a clarification answer for the user's question about a specific text fragment from the conversation.",
    input_schema: {
        type: "object" as const,
        properties: {
            answer: {
                type: "string",
                description: "A detailed explanation answering the user's clarification question about the selected fragment."
            }
        },
        required: ["answer"]
    }
};

export const REFINE_TOOL = {
    name: "refine_fragment",
    description: "Provide a refined, improved version of a specific text fragment based on user guidance. The returned text will replace the original fragment in-place.",
    input_schema: {
        type: "object" as const,
        properties: {
            refined_text: {
                type: "string",
                description: "The new, improved version of the text fragment. This should be only the replacement text, without any introductory or concluding remarks."
            },
            replace_start_unique: {
                type: "string",
                description: "A unique substring that appears exactly once in the original markdown, start of a fragment to be replaced"
            },
            replace_end_unique: {
                type: "string",
                description: "A unique substring that appears exactly once in the original markdown, end of a fragment to be replaced."
            }
        },
        required: ["refined_text", "replace_start_unique", "replace_end_unique"]
    }
};
