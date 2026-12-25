import {
  formStyle,
  fieldStyle,
  inputStyle,
  fieldsetStyle,
  legendStyle
} from "../shared/styles.js";
import {
  panelsRowStyle,
  sidePaneStyle,
  previewPaneStyle,
  previewTabsStyle,
  previewTabButtonStyle,
  previewPreStyle
} from "../shared/styles.js";
const fullRowStyle = {
  gridColumn: "1 / -1",
  display: "flex",
  gap: 8,
  alignItems: "center",
  flexWrap: "wrap",
  width: "100%"
};
const targetRowStyle = {
  display: "flex",
  gap: 6,
  flexWrap: "wrap",
  width: "100%"
};
const growInputStyle = (flexBasis) => ({
  ...inputStyle,
  width: "auto",
  flex: `1 1 ${flexBasis}px`,
  minWidth: 0
});
const livePreviewLabelStyle = {
  display: "inline-flex",
  alignItems: "center",
  gap: 4,
  fontSize: 12,
  marginLeft: "auto"
};
const treeListStyle = {
  display: "grid",
  gap: 4
};
const treeNodeButtonStyle = (depth, activeRow) => ({
  textAlign: "left",
  padding: `4px 8px 4px ${8 + depth * 14}px`,
  border: activeRow ? "1px solid #046b99" : "1px solid #d9dee3",
  background: activeRow ? "#e6f4fa" : "#fff",
  borderRadius: 4,
  fontFamily: "monospace",
  fontSize: 12,
  cursor: "pointer"
});
const treeActionsStyle = {
  display: "flex",
  gap: 6,
  flexWrap: "wrap"
};
const monoTextareaStyle = {
  ...inputStyle,
  fontFamily: "monospace"
};
const detailsStyle = {
  fontSize: 12
};
const detailsSummaryStyle = {
  cursor: "pointer",
  fontWeight: 600
};
const extraAttrsListStyle = {
  display: "grid",
  gap: 6,
  marginTop: 6
};
const extraAttrItemStyle = {
  display: "grid",
  gap: 2
};
const extraAttrRowStyle = {
  display: "flex",
  gap: 4
};
const extraAttrNameInputStyle = (hasError) => ({
  ...inputStyle,
  flex: "1 1 42%",
  minWidth: 0,
  borderColor: hasError ? "#c92a2a" : void 0
});
const extraAttrValueInputStyle = {
  ...inputStyle,
  flex: "1 1 48%",
  minWidth: 0
};
const errorTextStyle = {
  color: "#c92a2a"
};
export {
  detailsStyle,
  detailsSummaryStyle,
  errorTextStyle,
  extraAttrItemStyle,
  extraAttrNameInputStyle,
  extraAttrRowStyle,
  extraAttrValueInputStyle,
  extraAttrsListStyle,
  fieldStyle,
  fieldsetStyle,
  formStyle,
  fullRowStyle,
  growInputStyle,
  inputStyle,
  legendStyle,
  livePreviewLabelStyle,
  monoTextareaStyle,
  panelsRowStyle,
  previewPaneStyle,
  previewPreStyle,
  previewTabButtonStyle,
  previewTabsStyle,
  sidePaneStyle,
  targetRowStyle,
  treeActionsStyle,
  treeListStyle,
  treeNodeButtonStyle
};
