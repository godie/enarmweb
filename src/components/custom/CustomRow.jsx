const CustomRow = ({ children, className = '', ...props }) => {
  const combinedClassName = `row ${className}`.trim();

  return (
    <div className={combinedClassName} {...props}>
      {children}
    </div>
  );
};

export default CustomRow;
