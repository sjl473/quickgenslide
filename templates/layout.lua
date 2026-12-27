local layouts = {
  ["text-image"] = true,
  ["image-text"] = true,
  ["full-image"] = true,
  ["two-images"] = true,
}

local function hasLayoutClass(element)
  for _, class in ipairs(element.classes) do
    if layouts[class] then return class end
  end
  return nil
end

local function isImageBlock(block)
  if block.t ~= "Para" and block.t ~= "Plain" then return false end
  return #block.content == 1 and block.content[1].t == "Image"
end

local function toLatex(blocks)
  return pandoc.write(pandoc.Pandoc(blocks), "latex")
end

local function minipage(span, content)
  return "\\begin{minipage}[t]{\\ibmspan{" .. span .. "}}\n" ..
    "\\vspace*{0pt}\n" .. content .. "\n\\end{minipage}"
end

local function escapeLatex(text)
  local replacements = {
    ["\\"] = "\\textbackslash{}",
    ["{"] = "\\{",
    ["}"] = "\\}",
    ["&"] = "\\&",
    ["%"] = "\\%",
    ["$"] = "\\$",
    ["#"] = "\\#",
    ["_"] = "\\_",
  }
  return (text:gsub("[\\{}&%%$#_]", replacements))
end

local function prepareImage(block, fullPage)
  local image = block.content[1]
  local height = fullPage and "58mm" or "45mm"
  local caption = escapeLatex(pandoc.utils.stringify(image.caption))
  if caption == "" then caption = "Image" end
  return "\\centering\n" ..
    "\\includegraphics[width=\\linewidth,height=" .. height ..
      ",keepaspectratio]{" .. image.src .. "}\n" ..
    "\\vspace{1mm}\n" ..
    "{\\footnotesize\\color{SlideCaption}" .. caption .. "\\par}"
end

local function gutter()
  return "\\hspace{\\ibmgutter}%\n"
end

function Div(element)
  local layout = hasLayoutClass(element)
  if not layout then return nil end

  local textBlocks, imageBlocks = {}, {}
  for _, block in ipairs(element.content) do
    if isImageBlock(block) then
      table.insert(imageBlocks, block)
    else
      table.insert(textBlocks, block)
    end
  end

  if layout == "full-image" and #imageBlocks > 0 then
    return pandoc.RawBlock("latex", minipage(16, prepareImage(imageBlocks[1], true)))
  end

  if layout == "two-images" and #imageBlocks >= 2 then
    return pandoc.RawBlock("latex",
      minipage(8, prepareImage(imageBlocks[1], false)) .. gutter() ..
      minipage(8, prepareImage(imageBlocks[2], false)))
  end

  if #imageBlocks == 0 then return element end
  local text = #textBlocks > 0 and toLatex(textBlocks) or "\\mbox{}"
  local image = prepareImage(imageBlocks[1], false)
  if layout == "text-image" then
    return pandoc.RawBlock("latex", minipage(8, text) .. gutter() .. minipage(8, image))
  end
  if layout == "image-text" then
    return pandoc.RawBlock("latex", minipage(8, image) .. gutter() .. minipage(8, text))
  end
  return element
end
