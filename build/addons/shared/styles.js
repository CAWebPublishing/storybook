const formStyle = {
  display: "grid",
  gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 260px), 1fr))",
  gap: 10,
  padding: 12,
  alignItems: "start",
  alignContent: "start",
  boxSizing: "border-box",
  width: "100%",
  maxWidth: "100%",
  height: "100%",
  maxHeight: "100%",
  overflowY: "auto",
  overflowX: "hidden"
};
const fieldsetStyle = {
  display: "grid",
  gap: 8,
  margin: 0,
  padding: 10,
  minWidth: 0,
  width: "100%",
  boxSizing: "border-box",
  border: "1px solid #d9dee3",
  borderRadius: 6
};
const legendStyle = {
  padding: "0 4px",
  fontSize: 12,
  fontWeight: 700
};
const fieldStyle = {
  display: "grid",
  gap: 4,
  minWidth: 0,
  fontSize: 12
};
const inputStyle = {
  width: "100%",
  minWidth: 0,
  boxSizing: "border-box",
  padding: "4px 6px",
  fontSize: 12
};
const panelsRowStyle = (isWide) => ({
  gridColumn: "1 / -1",
  display: "flex",
  flexDirection: isWide ? "row" : "column",
  flexWrap: "nowrap",
  alignItems: isWide ? "stretch" : "start",
  gap: 10,
  width: "100%",
  minWidth: 0
});
const sidePaneStyle = (isWide, width) => ({
  ...fieldsetStyle,
  flex: isWide ? `0 0 ${width}px` : "none",
  width: isWide ? width : "100%"
});
const previewPaneStyle = (isWide) => ({
  ...fieldsetStyle,
  flex: isWide ? "1 1 0%" : "none",
  width: isWide ? "auto" : "100%",
  minWidth: 0,
  display: "flex",
  flexDirection: "column"
});
const previewTabsStyle = {
  display: "flex",
  gap: 6
};
const previewTabButtonStyle = (isActive) => ({
  fontWeight: isActive ? 700 : 400
});
const previewPreStyle = {
  margin: 0,
  padding: 8,
  flex: "1 1 auto",
  minHeight: 160,
  background: "#f6f8fa",
  border: "1px solid #d9dee3",
  borderRadius: 4,
  fontSize: 11,
  overflow: "auto"
};
export {
  fieldStyle,
  fieldsetStyle,
  formStyle,
  inputStyle,
  legendStyle,
  panelsRowStyle,
  previewPaneStyle,
  previewPreStyle,
  previewTabButtonStyle,
  previewTabsStyle,
  sidePaneStyle
};
