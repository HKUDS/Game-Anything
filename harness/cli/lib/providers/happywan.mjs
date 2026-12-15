import { videoProvider } from './_video.mjs';
export default {
  ...videoProvider('happywan', 2, 45),
  settings: ({ DASHSCOPE_WORKSPACE_ID, DASHSCOPE_REGION }) => ({ DASHSCOPE_WORKSPACE_ID, DASHSCOPE_REGION }),
};
