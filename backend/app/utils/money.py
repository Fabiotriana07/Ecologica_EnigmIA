def format_cop(value: int) -> str:
    """450000 → "$ 450.000" """
    return "$ " + f"{int(value):,}".replace(",", ".")
